/**
 * Where the event's data lives. In AWS this is one DynamoDB table (on-demand, so it costs nothing
 * when idle); locally and in tests it is an in-memory copy with the same behaviour.
 *
 * Table layout (partition key `pk`, sort key `sk`):
 *   GUEST    / <token>   one item per guest
 *   RESPONSE / <id>      one survey response: the guest's token, or for an anonymous survey a random-looking id
 *   DOC      / <name>    settings: survey, after (thank-you + winners), automation
 *   LOCK     / <name>    short-lived locks so two senders never email the same guest twice
 */
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { BatchWriteCommand, DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import type { Answers } from '../src/lib/survey';

export type Guest = {
  /** name is the full name, used in emails and on the card; first and last name come from HR's file. */
  token: string; name: string; firstName?: string; lastName?: string; email: string; department: string;
  /** Table number, as in HR's file. Guests have no seat number (older records may still hold an unused seat). */
  table?: string; seat?: string;
  createdAt: string;
  invitedAt?: string;
  /** From the RSVP page, which has been removed: kept on older records, no longer read. */
  receivedAt?: string; rsvp?: '' | 'Yes' | 'No'; rsvpAt?: string;
  /**
   * Attendance on the night. HR checks the guest in at the entrance (QR scan, or by name if they have
   * no QR); everyone not checked in by the cut-off is marked Absent. '' means a check-in was undone.
   */
  attendance?: '' | 'Present' | 'Absent'; checkedInAt?: string; checkInVia?: '' | 'QR' | 'Name';
  r14At?: string; r7At?: string; r1At?: string;
  /** The last Monday countdown email; one a week. */
  weeklyAt?: string;
  surveySentAt?: string; thanksSentAt?: string; lastError?: string;
  /** Anonymous survey only: this guest has answered. A yes/no, never linked to which answers are theirs. */
  anonAnswered?: boolean;
  /** A test guest made by "Send a test invitation": left out of counts and every bulk email. */
  test?: boolean;
};
/**
 * One person's answers. `token` is the response id: the guest's token when names are recorded, or
 * `anon-…` for an anonymous survey, in which case name and department are left empty.
 */
export type SurveyResponse = { token: string; submittedAt: string; name: string; department: string; via?: 'email' | 'link'; answers: Answers };

export interface Store {
  listGuests(): Promise<Guest[]>;
  getGuest(token: string): Promise<Guest | null>;
  putGuests(guests: Guest[]): Promise<void>;
  updateGuest(token: string, patch: Partial<Guest>): Promise<void>;
  deleteGuest(token: string): Promise<void>;
  getDoc<T>(name: string): Promise<T | null>;
  putDoc(name: string, value: unknown): Promise<void>;
  listResponses(): Promise<SurveyResponse[]>;
  putResponse(r: SurveyResponse): Promise<void>;
  /** Takes a named lock for up to `ms`. Returns false if someone else holds it. */
  lock(name: string, ms: number): Promise<boolean>;
  unlock(name: string): Promise<void>;
}

const byOrder = (a: Guest, b: Guest) => a.createdAt.localeCompare(b.createdAt) || a.name.localeCompare(b.name);

export class MemoryStore implements Store {
  guests = new Map<string, Guest>();
  docs = new Map<string, unknown>();
  responses = new Map<string, SurveyResponse>();
  locks = new Map<string, number>();
  async listGuests() { return [...this.guests.values()].map((g) => ({ ...g })).sort(byOrder); }
  async getGuest(token: string) { const g = this.guests.get(token); return g ? { ...g } : null; }
  async putGuests(list: Guest[]) { list.forEach((g) => this.guests.set(g.token, { ...g })); }
  async updateGuest(token: string, patch: Partial<Guest>) {
    const g = this.guests.get(token); if (!g) return;
    Object.entries(patch).forEach(([k, v]) => { if (v !== undefined) (g as Record<string, unknown>)[k] = v; });
  }
  async deleteGuest(token: string) { this.guests.delete(token); }
  async getDoc<T>(name: string) { const v = this.docs.get(name); return v === undefined ? null : (JSON.parse(JSON.stringify(v)) as T); }
  async putDoc(name: string, value: unknown) { this.docs.set(name, JSON.parse(JSON.stringify(value))); }
  async listResponses() { return [...this.responses.values()]; }
  async putResponse(r: SurveyResponse) { this.responses.set(r.token, { ...r }); }
  async lock(name: string, ms: number) {
    const until = this.locks.get(name) ?? 0;
    if (until > Date.now()) return false;
    this.locks.set(name, Date.now() + ms); return true;
  }
  async unlock(name: string) { this.locks.delete(name); }
}

export class DynamoStore implements Store {
  private db: DynamoDBDocumentClient;
  constructor(private table: string, client = new DynamoDBClient({})) {
    this.db = DynamoDBDocumentClient.from(client, { marshallOptions: { removeUndefinedValues: true } });
  }
  private async queryAll<T>(pk: string): Promise<T[]> {
    const out: T[] = [];
    let start: Record<string, unknown> | undefined;
    do {
      const res = await this.db.send(new QueryCommand({
        TableName: this.table, KeyConditionExpression: 'pk = :pk', ExpressionAttributeValues: { ':pk': pk }, ExclusiveStartKey: start,
      }));
      (res.Items ?? []).forEach((i) => { const { pk: _p, sk: _s, ...rest } = i; out.push(rest as T); });
      start = res.LastEvaluatedKey;
    } while (start);
    return out;
  }
  async listGuests() { return (await this.queryAll<Guest>('GUEST')).sort(byOrder); }
  async getGuest(token: string) {
    const res = await this.db.send(new GetCommand({ TableName: this.table, Key: { pk: 'GUEST', sk: token } }));
    if (!res.Item) return null;
    const { pk: _p, sk: _s, ...g } = res.Item; return g as Guest;
  }
  async putGuests(list: Guest[]) {
    for (let i = 0; i < list.length; i += 25) {
      let items: Record<string, unknown>[] | undefined = list.slice(i, i + 25).map((g) => ({ PutRequest: { Item: { pk: 'GUEST', sk: g.token, ...g } } }));
      for (let attempt = 0; items?.length && attempt < 6; attempt++) {
        const res = await this.db.send(new BatchWriteCommand({ RequestItems: { [this.table]: items } }));
        items = res.UnprocessedItems?.[this.table] as Record<string, unknown>[] | undefined;
        if (items?.length) await new Promise((r) => setTimeout(r, 100 * 2 ** attempt));
      }
      if (items?.length) throw new Error('Some guests could not be saved. Please try again.');
    }
  }
  async updateGuest(token: string, patch: Partial<Guest>) {
    const entries = Object.entries(patch).filter(([k, v]) => v !== undefined && k !== 'token');
    if (!entries.length) return;
    await this.db.send(new UpdateCommand({
      TableName: this.table, Key: { pk: 'GUEST', sk: token },
      ConditionExpression: 'attribute_exists(pk)',
      UpdateExpression: 'SET ' + entries.map((_, i) => `#k${i} = :v${i}`).join(', '),
      ExpressionAttributeNames: Object.fromEntries(entries.map(([k], i) => [`#k${i}`, k])),
      ExpressionAttributeValues: Object.fromEntries(entries.map(([, v], i) => [`:v${i}`, v])),
    }));
  }
  async deleteGuest(token: string) {
    await this.db.send(new DeleteCommand({ TableName: this.table, Key: { pk: 'GUEST', sk: token } }));
  }
  async getDoc<T>(name: string) {
    const res = await this.db.send(new GetCommand({ TableName: this.table, Key: { pk: 'DOC', sk: name } }));
    return res.Item ? (res.Item.value as T) : null;
  }
  async putDoc(name: string, value: unknown) {
    await this.db.send(new PutCommand({ TableName: this.table, Item: { pk: 'DOC', sk: name, value } }));
  }
  async listResponses() { return this.queryAll<SurveyResponse>('RESPONSE'); }
  async putResponse(r: SurveyResponse) {
    await this.db.send(new PutCommand({ TableName: this.table, Item: { pk: 'RESPONSE', sk: r.token, ...r } }));
  }
  async lock(name: string, ms: number) {
    const now = Date.now();
    try {
      await this.db.send(new PutCommand({
        TableName: this.table, Item: { pk: 'LOCK', sk: name, until: now + ms, expires: Math.ceil((now + ms) / 1000) + 3600 },
        ConditionExpression: 'attribute_not_exists(pk) OR #u < :now',
        ExpressionAttributeNames: { '#u': 'until' }, ExpressionAttributeValues: { ':now': now },
      }));
      return true;
    } catch (e) {
      if ((e as Error).name === 'ConditionalCheckFailedException') return false;
      throw e;
    }
  }
  async unlock(name: string) {
    await this.db.send(new DeleteCommand({ TableName: this.table, Key: { pk: 'LOCK', sk: name } }));
  }
}
