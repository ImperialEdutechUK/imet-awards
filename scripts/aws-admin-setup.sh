#!/usr/bin/env bash
# ONE-TIME setup, run by the AWS account administrator (someone allowed to create IAM users and policies).
#   bash scripts/aws-admin-setup.sh <admin-profile>
# It creates, all limited to this project:
#   1. policy imet-gala-cfn-exec   what CloudFormation may create for the gala (infra/iam/cfn-exec-policy.json)
#   2. CDK bootstrap (qualifier imetgala) in eu-west-2 and us-east-1, using that policy
#   3. user imet-gala-deploy with policy imet-gala-deploy (infra/iam/deploy-user-policy.json)
#   4. an access key for that user, saved as the local AWS profile "imet-gala" (never printed)
set -euo pipefail
ADMIN="${1:?Usage: bash scripts/aws-admin-setup.sh <admin-profile>}"
ACCOUNT=174976254754
ZONE=awards.imet.lk          # the site's zone, delegated to this account by IT with an NS record in imet.lk
OLD_ZONE=imperial.imet.lk    # the previous zone: deploys still delete the old gala.imperial.imet.lk records there
cd "$(dirname "$0")/.."
aws() { command aws --profile "$ADMIN" "$@"; }
zone_id() { aws route53 list-hosted-zones-by-name --dns-name "$1" --query "HostedZones[?Name=='$1.'].Id | [0]" --output text | tr -d '\r' | sed 's#/hostedzone/##'; }

[ "$(aws sts get-caller-identity --query Account --output text | tr -d '\r')" = "$ACCOUNT" ] || { echo "Profile $ADMIN is not in account $ACCOUNT"; exit 1; }
ZONE_ID=$(zone_id "$ZONE")
[ -n "$ZONE_ID" ] && [ "$ZONE_ID" != "None" ] || { echo "Route 53 zone $ZONE not found in this account"; exit 1; }
echo "Zone $ZONE: $ZONE_ID"
OLD_ZONE_ID=$(zone_id "$OLD_ZONE")
if [ -z "$OLD_ZONE_ID" ] || [ "$OLD_ZONE_ID" = "None" ]; then OLD_ZONE_ID=$ZONE_ID; else echo "Old zone $OLD_ZONE: $OLD_ZONE_ID"; fi

tmp=$(mktemp -d)
sed -e "s/__ACCOUNT__/$ACCOUNT/g" -e "s/__ZONE_ID__/$ZONE_ID/g" -e "s/__OLD_ZONE_ID__/$OLD_ZONE_ID/g" infra/iam/cfn-exec-policy.json > "$tmp/exec.json"
sed -e "s/__ACCOUNT__/$ACCOUNT/g" infra/iam/deploy-user-policy.json > "$tmp/deploy.json"

upsert_policy() { # name file
  local arn="arn:aws:iam::$ACCOUNT:policy/$1"
  if aws iam get-policy --policy-arn "$arn" >/dev/null 2>&1; then
    # keep at most 5 versions: drop the oldest non-default one first
    old=$(aws iam list-policy-versions --policy-arn "$arn" --query "Versions[?IsDefaultVersion==\`false\`].VersionId" --output text | tr -d '\r' | awk '{print $NF}')
    [ "$(aws iam list-policy-versions --policy-arn "$arn" --query 'length(Versions)' --output text | tr -d '\r')" -ge 5 ] && aws iam delete-policy-version --policy-arn "$arn" --version-id "$old"
    aws iam create-policy-version --policy-arn "$arn" --policy-document "file://$2" --set-as-default >/dev/null
  else
    aws iam create-policy --policy-name "$1" --policy-document "file://$2" >/dev/null
  fi
  echo "Policy $1 ready"
}
upsert_policy imet-gala-cfn-exec "$tmp/exec.json"
upsert_policy imet-gala-deploy "$tmp/deploy.json"

echo "Bootstrapping CDK (qualifier imetgala) in eu-west-2 and us-east-1..."
npx cdk bootstrap "aws://$ACCOUNT/eu-west-2" "aws://$ACCOUNT/us-east-1" --profile "$ADMIN" \
  --qualifier imetgala --toolkit-stack-name CDKToolkit-imet-gala \
  --cloudformation-execution-policies "arn:aws:iam::$ACCOUNT:policy/imet-gala-cfn-exec"

if ! aws iam get-user --user-name imet-gala-deploy >/dev/null 2>&1; then
  aws iam create-user --user-name imet-gala-deploy --tags Key=project,Value=imet-gala >/dev/null
fi
aws iam attach-user-policy --user-name imet-gala-deploy --policy-arn "arn:aws:iam::$ACCOUNT:policy/imet-gala-deploy"
echo "User imet-gala-deploy ready"

if [ "$(aws iam list-access-keys --user-name imet-gala-deploy --query 'length(AccessKeyMetadata)' --output text | tr -d '\r')" = "0" ]; then
  read -r KEY SECRET < <(aws iam create-access-key --user-name imet-gala-deploy --query 'AccessKey.[AccessKeyId,SecretAccessKey]' --output text | tr -d '\r')
  command aws configure set aws_access_key_id "$KEY" --profile imet-gala
  command aws configure set aws_secret_access_key "$SECRET" --profile imet-gala
  command aws configure set region eu-west-2 --profile imet-gala
  unset KEY SECRET
  echo "Access key saved as local AWS profile 'imet-gala' (not shown)."
else
  echo "imet-gala-deploy already has an access key; not creating another."
fi
rm -rf "$tmp"
echo "Done. Next: bash scripts/set-secrets.sh, then npm run deploy (see docs/AWS-SETUP.md)."
