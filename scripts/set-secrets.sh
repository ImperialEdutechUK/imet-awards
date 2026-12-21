#!/usr/bin/env bash
# Stores the site's secrets in SSM Parameter Store (standard tier: free). Run before the first deploy,
# and again any time you want to change the staff password:   bash scripts/set-secrets.sh
#   /imet-gala/admin-password   the staff dashboard password (you type it; it is not shown)
#   /imet-gala/session-secret   signs staff sessions (random; changing it signs everyone out)
#   /imet-gala/origin-secret    lets only CloudFront call the API (random; created once)
set -euo pipefail
export MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL="*" # stop Git Bash on Windows turning /imet-gala/... into a file path
export AWS_PROFILE="${AWS_PROFILE_OVERRIDE:-imet-gala}" AWS_REGION=eu-west-2
P=/imet-gala
rand() { node -e "process.stdout.write(require('crypto').randomBytes(32).toString('hex'))"; }

read -r -s -p "New staff dashboard password (at least 12 characters): " PW; echo
[ ${#PW} -ge 12 ] || { echo "Too short."; exit 1; }
aws ssm put-parameter --name "$P/admin-password" --type SecureString --value "$PW" --overwrite >/dev/null
unset PW
aws ssm put-parameter --name "$P/session-secret" --type SecureString --value "$(rand)" --overwrite >/dev/null
# The origin secret is created once; changing it needs a redeploy so CloudFront sends the new value.
aws ssm get-parameter --name "$P/origin-secret" >/dev/null 2>&1 || aws ssm put-parameter --name "$P/origin-secret" --type String --value "$(rand)" >/dev/null
echo "Secrets saved. The Lambda reads them on its next cold start (within minutes, or at the next deploy)."
