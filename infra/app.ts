#!/usr/bin/env node
/**
 * AWS infrastructure for awards.imet.lk. Two stacks:
 *  - ImetGala-Cert (us-east-1): the HTTPS certificate. CloudFront only accepts certificates from us-east-1.
 *  - ImetGala-Site (eu-west-2): website files, API, database, email and the hourly schedule.
 * Deploy with `npm run deploy` using the imet-gala AWS profile (see docs/AWS-SETUP.md).
 */
import { App } from 'aws-cdk-lib';
import { CertStack } from './cert-stack';
import { SETTINGS } from './settings';
import { SiteStack } from './site-stack';

const app = new App();
const account = process.env.CDK_DEFAULT_ACCOUNT ?? SETTINGS.account;

const cert = new CertStack(app, 'ImetGala-Cert', {
  env: { account, region: 'us-east-1' },
  crossRegionReferences: true,
  description: 'Imperial Excellence Awards & Gala: HTTPS certificate for CloudFront',
});

new SiteStack(app, 'ImetGala-Site', {
  env: { account, region: SETTINGS.region },
  crossRegionReferences: true,
  certificate: cert.certificate,
  description: 'Imperial Excellence Awards & Gala: website, API, data, email and schedule',
});
