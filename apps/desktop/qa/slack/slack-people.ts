import type { SlackStub } from '@relay/config/test-infra';

export const OWNER = 'U0OWNER';
export const PETRA = 'U0PETRA';
export const MAREK = 'U0MAREK';

const person = (id: string, name: string, displayName: string) => ({
  id,
  name,
  real_name: displayName,
  profile: { display_name: displayName },
});

export const addPeople = (stub: SlackStub): void => {
  stub.users.splice(0, stub.users.length);
  stub.users.push(
    person(OWNER, 'olivia', 'Olívia Vlastná'),
    person(PETRA, 'petra', 'Petra Nováková'),
    person(MAREK, 'marek', 'Marek Kováč'),
  );
};
