import path from 'node:path';
import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib';
import type * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction, OutputFormat } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as targets from 'aws-cdk-lib/aws-route53-targets';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment';
import * as scheduler from 'aws-cdk-lib/aws-scheduler';
import * as schedulerTargets from 'aws-cdk-lib/aws-scheduler-targets';
import * as ses from 'aws-cdk-lib/aws-ses';
import * as ssm from 'aws-cdk-lib/aws-ssm';
import type { Construct } from 'constructs';
import { SETTINGS } from './settings';

type Props = StackProps & { certificate: acm.ICertificate };
const root = path.join(__dirname, '..');

// Pages in the static build. Any other address without a file extension shows the not-found page.
const PAGES = ['invite', 'ticket', 'scan', 'staff', 'staff/checkin', 'survey', '404', 'chief-guest/ranjith_bandara', 'chief-guest/sampath_sri_jayasinghe', 'chief-guest/sashika_nisansala'];

/**
 * Everything is pay-per-use, so an idle event site costs close to nothing:
 * S3 + CloudFront (free tier: 1 TB and 10 M requests a month), one Lambda with a function URL
 * (no API Gateway charge), DynamoDB on demand, SES ($0.10 per 1,000 emails),
 * EventBridge Scheduler (free tier: 14 M invocations) and SSM standard parameters (free).
 */
export class SiteStack extends Stack {
  constructor(scope: Construct, id: string, props: Props) {
    super(scope, id, props);
    const zone = route53.HostedZone.fromLookup(this, 'Zone', { domainName: SETTINGS.zoneName });
    const baseUrl = `https://${SETTINGS.siteDomain}`;

    /* ---------------- data: one on-demand DynamoDB table */
    const table = new dynamodb.Table(this, 'Table', {
      partitionKey: { name: 'pk', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'sk', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: 'expires', // old send locks clean themselves up
      deletionProtection: true,
      removalPolicy: RemovalPolicy.RETAIN, // guest data is never deleted with the stack
    });

    /* ---------------- survey attachments: private bucket, uploads go straight from the browser */
    const uploads = new s3.Bucket(this, 'UploadsBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: RemovalPolicy.RETAIN, // guests' files are kept even if the stack is removed
      cors: [{ allowedOrigins: [baseUrl], allowedMethods: [s3.HttpMethods.POST], allowedHeaders: ['*'], maxAge: 3000 }],
      lifecycleRules: [{ abortIncompleteMultipartUploadAfter: Duration.days(1) }],
    });

    /* ---------------- email: SES domain identity for awards.imet.lk, signed with DKIM */
    const mailFromDomain = `mail.${SETTINGS.siteDomain}`;
    const identity = new ses.EmailIdentity(this, 'MailIdentity', {
      identity: ses.Identity.domain(SETTINGS.siteDomain),
      mailFromDomain,
    });
    // A trailing dot stops CDK from appending the zone name to these deploy-time names.
    identity.dkimRecords.forEach((r, i) => new route53.CnameRecord(this, `Dkim${i + 1}`, { zone, recordName: `${r.name}.`, domainName: r.value, ttl: Duration.hours(1) }));
    new route53.MxRecord(this, 'MailFromMx', { zone, recordName: mailFromDomain, values: [{ priority: 10, hostName: `feedback-smtp.${this.region}.amazonses.com` }] });
    new route53.TxtRecord(this, 'MailFromSpf', { zone, recordName: mailFromDomain, values: ['v=spf1 include:amazonses.com ~all'] });
    // Mail claiming to be from this subdomain must pass DKIM or SPF, or receivers quarantine it.
    new route53.TxtRecord(this, 'Dmarc', { zone, recordName: `_dmarc.${SETTINGS.siteDomain}`, values: ['v=DMARC1; p=quarantine; adkim=r; aspf=r'] });

    /* ---------------- API: one Lambda for /api/* and for the hourly schedule */
    const logGroup = new logs.LogGroup(this, 'ApiLogs', { retention: logs.RetentionDays.ONE_MONTH, removalPolicy: RemovalPolicy.DESTROY });
    const api = new NodejsFunction(this, 'Api', {
      entry: path.join(root, 'server/lambda.ts'),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64, // cheaper per millisecond
      memorySize: 512,
      timeout: Duration.minutes(14), // web requests reply within ~25 s; the hourly run may take longer
      logGroup,
      environment: {
        TABLE_NAME: table.tableName,
        UPLOAD_BUCKET: uploads.bucketName,
        PUBLIC_BASE_URL: baseUrl,
        MAIL_FROM: `"${SETTINGS.mailFromName}" <${SETTINGS.mailFrom}>`,
        PARAM_PREFIX: SETTINGS.paramPrefix,
        NODE_OPTIONS: '--enable-source-maps',
      },
      // Bundle our pinned AWS SDK instead of the runtime's copy, which may predate SES inline attachments.
      bundling: { format: OutputFormat.CJS, minify: true, sourceMap: true, target: 'node22', externalModules: [] },
    });
    table.grantReadWriteData(api);
    uploads.grantPut(api); // signs guests' upload forms
    uploads.grantRead(api); // signs staff download links
    api.addToRolePolicy(new iam.PolicyStatement({
      actions: ['ssm:GetParameters'],
      resources: [this.formatArn({ service: 'ssm', resource: 'parameter', resourceName: SETTINGS.paramPrefix.replace(/^\//, '') + '/*' })],
    }));
    api.addToRolePolicy(new iam.PolicyStatement({ actions: ['ses:SendEmail', 'ses:SendRawEmail'], resources: [identity.emailIdentityArn] }));
    api.addToRolePolicy(new iam.PolicyStatement({ actions: ['ses:GetAccount'], resources: ['*'] }));
    const apiUrl = api.addFunctionUrl({ authType: lambda.FunctionUrlAuthType.NONE });

    new scheduler.Schedule(this, 'Hourly', {
      scheduleName: 'ImetGala-hourly',
      schedule: scheduler.ScheduleExpression.rate(Duration.hours(1)),
      target: new schedulerTargets.LambdaInvoke(api, { input: scheduler.ScheduleTargetInput.fromObject({ task: 'hourly' }), retryAttempts: 0 }),
      description: 'Marks absences after the cut-off; countdown reminders and scheduled survey / thank-you emails (sent only while switched on on /staff)',
    });

    /* ---------------- website: private S3 bucket behind CloudFront */
    const bucket = new s3.Bucket(this, 'SiteBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: RemovalPolicy.DESTROY, // only rebuildable website files live here
      autoDeleteObjects: true,
    });

    const rewrite = new cloudfront.Function(this, 'PrettyUrls', {
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      comment: 'Maps /invite to /invite.html; unknown pages to the not-found page',
      code: cloudfront.FunctionCode.fromInline(`
var PAGES = ${JSON.stringify(PAGES)};
function handler(event) {
  var r = event.request, uri = r.uri;
  if (uri === '/' || uri === '') { r.uri = '/index.html'; return r; }
  if (uri.length > 1 && uri.charAt(uri.length - 1) === '/') uri = uri.slice(0, -1);
  if (uri.indexOf('.') === -1) r.uri = PAGES.indexOf(uri.slice(1)) === -1 ? '/404.html' : uri + '.html';
  return r;
}`),
    });

    const headers = new cloudfront.ResponseHeadersPolicy(this, 'SecurityHeaders', {
      securityHeadersBehavior: {
        contentTypeOptions: { override: true },
        frameOptions: { frameOption: cloudfront.HeadersFrameOption.DENY, override: true },
        referrerPolicy: { referrerPolicy: cloudfront.HeadersReferrerPolicy.NO_REFERRER, override: true },
        strictTransportSecurity: { accessControlMaxAge: Duration.days(365), includeSubdomains: false, override: true },
      },
      customHeadersBehavior: { customHeaders: [{ header: 'Permissions-Policy', value: 'camera=(self)', override: true }] },
    });

    // CloudFront adds this secret header; the Lambda refuses any request without it.
    const originSecret = ssm.StringParameter.valueForStringParameter(this, `${SETTINGS.paramPrefix}/origin-secret`);
    const apiOrigin = new origins.FunctionUrlOrigin(apiUrl, {
      customHeaders: { 'x-origin-verify': originSecret },
      readTimeout: Duration.seconds(60),
    });
    const apiBehavior: cloudfront.BehaviorOptions = {
      origin: apiOrigin,
      viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.HTTPS_ONLY,
      allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
      cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
      originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
      responseHeadersPolicy: headers,
    };
    // The public winners list is the same for everyone: cache it as long as the API says (60 s).
    const winnersCache = new cloudfront.CachePolicy(this, 'WinnersCache', {
      defaultTtl: Duration.seconds(0), minTtl: Duration.seconds(0), maxTtl: Duration.minutes(5),
      enableAcceptEncodingGzip: true, enableAcceptEncodingBrotli: true,
    });

    const distribution = new cloudfront.Distribution(this, 'Cdn', {
      comment: SETTINGS.siteDomain,
      domainNames: [SETTINGS.siteDomain],
      certificate: props.certificate,
      priceClass: cloudfront.PriceClass.PRICE_CLASS_200, // includes edge locations in India, closest to Sri Lanka
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
      defaultRootObject: 'index.html',
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(bucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
        responseHeadersPolicy: headers,
        functionAssociations: [{ function: rewrite, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST }],
      },
      additionalBehaviors: {
        '/api/winners': { ...apiBehavior, allowedMethods: cloudfront.AllowedMethods.ALLOW_GET_HEAD, cachePolicy: winnersCache, originRequestPolicy: undefined },
        '/api/*': apiBehavior,
      },
    });

    new s3deploy.BucketDeployment(this, 'DeploySite', {
      sources: [s3deploy.Source.asset(path.join(root, 'out'))],
      destinationBucket: bucket,
      distribution,
      distributionPaths: ['/*'],
      cacheControl: [s3deploy.CacheControl.fromString('public, max-age=0, must-revalidate')],
      memoryLimit: 512,
    });

    new route53.ARecord(this, 'SiteA', { zone, recordName: SETTINGS.siteDomain, target: route53.RecordTarget.fromAlias(new targets.CloudFrontTarget(distribution)) });
    new route53.AaaaRecord(this, 'SiteAaaa', { zone, recordName: SETTINGS.siteDomain, target: route53.RecordTarget.fromAlias(new targets.CloudFrontTarget(distribution)) });

    new CfnOutput(this, 'SiteUrl', { value: baseUrl });
    new CfnOutput(this, 'DistributionId', { value: distribution.distributionId });
    new CfnOutput(this, 'TableName', { value: table.tableName });
  }
}
