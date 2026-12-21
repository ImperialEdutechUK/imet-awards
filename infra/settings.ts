/** The few values that describe where the event runs. Change them here only. */
export const SETTINGS = {
  account: '174976254754',
  region: 'eu-west-2',
  zoneName: 'awards.imet.lk', // Route 53 hosted zone in this account; IT delegated it from imet.lk with an NS record
  siteDomain: 'awards.imet.lk',
  mailFrom: 'noreply@awards.imet.lk',
  mailFromName: 'Imperial Excellence Awards',
  /** SSM Parameter Store path holding admin-password, session-secret and origin-secret. */
  paramPrefix: '/imet-gala',
} as const;
