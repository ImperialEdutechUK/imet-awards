# Deploying awards.imet.lk on AWS

Account **174976254754**, region **eu-west-2 (London)**; the HTTPS certificate is created in **us-east-1**, the only region CloudFront accepts certificates from. Route 53 zone: **awards.imet.lk**, in this account. IT delegated it from their `imet.lk` zone with one NS record, so every record under awards.imet.lk is managed here and IT never has to add anything.

Everything below is run from the project folder in Git Bash (Windows) or a terminal (macOS/Linux), with Node.js 20+ and the AWS CLI v2 installed, after `npm install`.

## Step 1. One-time setup by the AWS administrator

Someone allowed to create IAM users and policies in the account runs:

```bash
bash scripts/aws-admin-setup.sh <their-admin-profile>
```

It creates only what this project needs, all scoped to it:

| What | Why |
| --- | --- |
| Policy **imet-gala-cfn-exec** ([infra/iam/cfn-exec-policy.json](../infra/iam/cfn-exec-policy.json)) | The only things a deployment may create: buckets named `imetgala-*`, functions, tables, roles, logs and schedules named `ImetGala-*`, DNS records in the `awards.imet.lk` zone (and the old `imperial.imet.lk` zone, while its records are removed), the SES identity for awards.imet.lk, CloudFront and certificates |
| CDK bootstrap, qualifier **imetgala**, in eu-west-2 and us-east-1 | A separate deployment toolkit (stack `CDKToolkit-imet-gala`) that uses the policy above, so it does not touch any other project's setup |
| User **imet-gala-deploy** with policy **imet-gala-deploy** ([infra/iam/deploy-user-policy.json](../infra/iam/deploy-user-policy.json)) | Can only deploy through this project's toolkit roles, manage the `/imet-gala/*` secrets, and read deployment status, logs and SES account status |
| An access key saved as the local AWS profile **imet-gala** | Used by `npm run deploy`. The key is written straight to `~/.aws/credentials` and never printed |

If the administrator runs it on their own computer instead, they give you the access key securely and you add it with `aws configure --profile imet-gala` (region `eu-west-2`).

> The existing profiles on the developer's computer (`strands-qa`, `learnsmart-admin` and others) are each limited to their own project and **cannot** create IAM users, so they cannot do this step.

## Step 2. Set the secrets

```bash
bash scripts/set-secrets.sh
```

You type the **staff dashboard password** (12+ characters, not shown). The script also creates the random session and CloudFront secrets. They are stored in SSM Parameter Store under `/imet-gala/` (standard tier: free). Run it again any time to change the staff password.

## Step 3. Deploy

```bash
npm run deploy
```

This builds the website, then deploys two stacks:

- **ImetGala-Cert** (us-east-1): the certificate. The first deploy waits a few minutes for DNS validation.
- **ImetGala-Site** (eu-west-2): bucket, CloudFront, Lambda, DynamoDB table, SES identity with DKIM, SPF and DMARC records, the hourly schedule, and the `gala` DNS records.

CDK shows any new security permissions and asks before applying them. The first CloudFront deployment takes 5 to 15 minutes. When it finishes, https://awards.imet.lk is live.

To preview changes without deploying: `npm run diff`.

## Step 4. Ask AWS for SES production access (once)

New AWS accounts can only email **verified addresses**, up to 200 a day (the "SES sandbox"). Before inviting real guests, request production access:

1. AWS console > **Amazon SES** (region **Europe (London)**) > **Get set up** > **Request production access**.
2. Mail type: **Transactional**. Website: `https://awards.imet.lk`.
3. Use case, for example: *"Internal staff awards event for about N iMET employees. HR uploads the invited staff list; each person receives one invitation, up to three reminders before the event, one survey and one thank-you email. All recipients are employees invited by HR; there is no public sign-up. Failed addresses are shown to HR and not retried."*

AWS usually answers within a day. Until then, test with your own addresses after verifying them in SES (**Identities > Create identity > Email address**).

Check the status at any time:

```bash
aws sesv2 get-account --profile imet-gala --region eu-west-2 --query "{production:ProductionAccessEnabled,quota:SendQuota}"
```

## Step 5. Check it

- Open https://awards.imet.lk and https://awards.imet.lk/staff, then sign in.
- In SES, **Identities > awards.imet.lk** should show **Verified** with DKIM **Successful** (it can take up to an hour after the first deploy).
- Work through the checklist in the [README](../README.md#6-checklist-before-sending-real-invitations).
- Server logs: CloudWatch > Log groups > `ImetGala-Site-ApiLogs…`.

## Day to day

| Task | How |
| --- | --- |
| Publish a change | `npm run deploy` |
| Change the staff password | `bash scripts/set-secrets.sh` (signs everyone out) |
| Run locally without AWS | `npm run dev` (in-memory data, emails never sent) |
| See what a deploy would change | `npm run diff` |

## Removing it after the event

1. Export anything HR wants to keep (guest list and survey answers can be downloaded from `/staff`).
2. `npx cdk destroy --all --profile imet-gala`. The DynamoDB table is **kept** on purpose; delete it in the DynamoDB console after turning off its deletion protection.
3. The administrator can then delete the `imet-gala-deploy` user, both `imet-gala-*` policies and the `CDKToolkit-imet-gala` stacks in both regions.
