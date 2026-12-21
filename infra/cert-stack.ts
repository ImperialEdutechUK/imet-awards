import { Stack, type StackProps } from 'aws-cdk-lib';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as route53 from 'aws-cdk-lib/aws-route53';
import type { Construct } from 'constructs';
import { SETTINGS } from './settings';

/** Free public certificate for the site domain, validated through the Route 53 zone. */
export class CertStack extends Stack {
  readonly certificate: acm.ICertificate;
  constructor(scope: Construct, id: string, props: StackProps) {
    super(scope, id, props);
    const zone = route53.HostedZone.fromLookup(this, 'Zone', { domainName: SETTINGS.zoneName });
    // The id is new on purpose: the cross-region export is named after it, and CDK never overwrites
    // an export whose name stays the same, so reusing the old id would keep handing out the old ARN.
    this.certificate = new acm.Certificate(this, 'AwardsCertificate', {
      domainName: SETTINGS.siteDomain,
      validation: acm.CertificateValidation.fromDns(zone),
    });
  }
}
