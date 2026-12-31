import { describe, expect, it } from 'vitest';
import { CONVERSATION_EVENTS } from '../src/live/slack-event-names';
import {
  SLACK_APP_MANIFEST,
  SLACK_USER_EVENTS,
  SLACK_USER_SCOPES,
  slackAppCreationUrl,
  slackManifestText,
  SOCKET_SCOPE,
} from '../src/manifest';
import { EVENT_SCOPES, METHOD_SCOPES } from '../src/manifest/slack-scopes';

const WINDOWS_URL_LIMIT = 2081;

describe('slack app manifest', () => {
  it('asks for the scopes of every method and event, each once', () => {
    const needed = [...Object.values(METHOD_SCOPES), ...Object.values(EVENT_SCOPES)].flat();

    expect(new Set(SLACK_USER_SCOPES)).toEqual(new Set(needed));
    expect(new Set(SLACK_USER_SCOPES).size).toBe(SLACK_USER_SCOPES.length);
  });

  it('subscribes to messages, reactions and changes of conversations', () => {
    expect(SLACK_USER_EVENTS).toEqual(
      expect.arrayContaining([
        'message.channels',
        'message.groups',
        'message.im',
        'message.mpim',
        'reaction_added',
        'reaction_removed',
        ...CONVERSATION_EVENTS,
      ]),
    );
  });

  it('names every scope that tells who joined a conversation', () => {
    expect(EVENT_SCOPES.member_joined_channel).toEqual([
      'channels:read',
      'groups:read',
      'mpim:read',
    ]);
  });

  it('uses Socket Mode, whose scope belongs only to the app token', () => {
    expect(SLACK_APP_MANIFEST.settings.socket_mode_enabled).toBe(true);
    expect(SLACK_USER_SCOPES).not.toContain(SOCKET_SCOPE);
  });

  it('opens Slack with the same manifest in an address Windows can open', () => {
    const address = slackAppCreationUrl();
    const url = new URL(address);

    expect(url.origin + url.pathname).toBe('https://api.slack.com/apps');
    expect(url.searchParams.get('new_app')).toBe('1');
    expect(JSON.parse(url.searchParams.get('manifest_json') ?? '')).toEqual(SLACK_APP_MANIFEST);
    expect(JSON.parse(slackManifestText())).toEqual(SLACK_APP_MANIFEST);
    expect(address.length).toBeLessThan(WINDOWS_URL_LIMIT);
  });
});
