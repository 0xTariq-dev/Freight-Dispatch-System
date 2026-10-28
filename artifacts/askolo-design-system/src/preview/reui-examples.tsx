import { lazy, type ComponentType } from 'react';

type ReUIExampleModule = {
  Pattern: ComponentType;
};

const exampleModules = import.meta.glob<ReUIExampleModule>(
  '../components/examples/c-*.tsx',
);

const familyNames: Record<string, string> = {
  accordion: 'Accordion',
  alert: 'Alert',
  'alert-dialog': 'Alert dialog',
  avatar: 'Avatar',
  badge: 'Badge',
  breadcrumb: 'Breadcrumb',
  bubble: 'Message bubble',
  button: 'Button',
  'event-calendar': 'Project calendar',
  'input-group': 'Input group',
};

const exampleNames: Record<string, string> = {
  'c-button-14': 'Button with an icon on the left',
  'c-button-43': 'Menu trigger button',
  'c-event-calendar-4': 'Interactive project calendar',
};

const exampleDescriptions: Record<string, string> = {
  'c-event-calendar-4':
    'Askolo project calendar with interactive event and milestone patterns.',
};

const avatarExamples = examples(
  'c-avatar-6',
  'c-avatar-7',
  'c-avatar-10',
  'c-avatar-11',
  'c-avatar-12',
  'c-avatar-16',
  'c-avatar-28',
  'c-avatar-35',
);
const badgeExamples = examples(
  'c-badge-19',
  'c-badge-20',
  'c-badge-21',
  'c-badge-24',
);
const accordionExamples = examples(
  'c-accordion-3',
  'c-accordion-4',
  'c-accordion-9',
  'c-accordion-11',
);
const bubbleExamples = examples('c-bubble-2', 'c-bubble-5', 'c-bubble-7');

function examples(...slugs: string[]) {
  return slugs.map((slug) => {
    const familyEnd = slug.lastIndexOf('-');
    const family = slug.slice(2, familyEnd);
    const variant = slug.slice(familyEnd + 1);
    const loader = exampleModules[`../components/examples/${slug}.tsx`];

    if (!loader) {
      throw new Error(`Missing ReUI example module: ${slug}`);
    }

    return {
      id: slug === 'c-button-14' ? slug : `reui-example-${slug}`,
      name: exampleNames[slug] ?? `${familyNames[family] ?? family} ${variant}`,
      description:
        exampleDescriptions[slug] ?? `ReUI example ${slug}.`,
      Page: lazy(async () => {
        const module = await loader();
        return { default: module.Pattern };
      }),
    };
  });
}

export const REUI_EXAMPLE_ENTRIES = {
  actions: examples(
    'c-button-14',
    'c-button-17',
    'c-button-22',
    'c-button-25',
    'c-button-34',
    'c-button-35',
    'c-button-36',
    'c-button-39',
    'c-button-41',
    'c-button-42',
    'c-button-48',
    'c-button-50',
    'c-button-51',
    'c-button-52',
    'c-button-53',
    'c-button-61',
  ),
  forms: examples(
    'c-input-group-2',
    'c-input-group-8',
    'c-input-group-12',
    'c-input-group-17',
    'c-input-group-22',
    'c-input-group-23',
    'c-input-group-32',
    'c-input-group-33',
    'c-input-group-35',
    'c-input-group-39',
  ),
  overlays: examples(
    'c-alert-dialog-1',
    'c-alert-dialog-2',
    'c-alert-dialog-3',
    'c-alert-dialog-5',
    'c-alert-dialog-6',
    'c-alert-dialog-7',
    'c-alert-dialog-8',
    'c-alert-dialog-9',
    'c-alert-dialog-13',
    'c-alert-dialog-14',
  ),
  menus: [
    ...examples('c-breadcrumb-2', 'c-breadcrumb-5', 'c-breadcrumb-14'),
    ...examples('c-button-43'),
  ],
  avatars: avatarExamples,
  badges: badgeExamples,
  feedback: examples(
    'c-alert-3',
    'c-alert-13',
    'c-alert-14',
    'c-alert-15',
    'c-alert-20',
  ),
  content: [...accordionExamples, ...bubbleExamples],
  appliedExamples: examples('c-event-calendar-4'),
};