import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../components/reui/ui/card';

const baseComponents = [
  {
    name: 'Alert',
    path: 'reui/alert',
    description: 'Inline status and message patterns.',
  },
  {
    name: 'Autocomplete',
    path: 'reui/autocomplete',
    description: 'Searchable option selection.',
  },
  {
    name: 'Badge',
    path: 'reui/badge',
    description: 'Compact status and category labels.',
  },
  {
    name: 'Cascader',
    path: 'reui/cascader/cascader',
    description: 'Hierarchical path selection.',
  },
  {
    name: 'Code block',
    path: 'reui/code-block/code-block',
    description: 'Source code presentation.',
  },
  {
    name: 'Data grid',
    path: 'reui/data-grid/data-grid',
    description: 'Tabular data with sorting and filtering.',
  },
  {
    name: 'Date selector',
    path: 'reui/date-selector',
    description: 'Date input with calendar selection.',
  },
  {
    name: 'Event calendar',
    path: 'reui/event-calendar/event-calendar',
    description: 'Calendar views for scheduled events.',
  },
  {
    name: 'Filters',
    path: 'reui/filters/filters',
    description: 'Composed filtering controls.',
  },
  {
    name: 'Frame',
    path: 'reui/frame',
    description: 'A framed content surface.',
  },
  {
    name: 'Gantt',
    path: 'reui/gantt/gantt',
    description: 'Project tasks arranged on a timeline.',
  },
  {
    name: 'Icon stack',
    path: 'reui/icon-stack',
    description: 'Layered icon presentation.',
  },
  {
    name: 'Icon tile',
    path: 'reui/icon-tile',
    description: 'An icon presented in a tile.',
  },
  {
    name: 'Kanban',
    path: 'reui/kanban',
    description: 'A draggable board of columns and items.',
  },
  {
    name: 'Number field',
    path: 'reui/number-field',
    description: 'Numeric input controls.',
  },
  {
    name: 'Phone input',
    path: 'reui/phone-input',
    description: 'Phone number input with country formatting.',
  },
  {
    name: 'Rating',
    path: 'reui/rating',
    description: 'Rating selection controls.',
  },
  {
    name: 'Scrollspy',
    path: 'reui/scrollspy',
    description: 'Scroll-aware section navigation.',
  },
  {
    name: 'Sortable',
    path: 'reui/sortable',
    description: 'Sortable drag-and-drop items.',
  },
  {
    name: 'Stepper',
    path: 'reui/stepper',
    description: 'A multi-step progress pattern.',
  },
  {
    name: 'Timeline',
    path: 'reui/timeline',
    description: 'Chronological entries.',
  },
  {
    name: 'Tree',
    path: 'reui/tree',
    description: 'Hierarchical tree navigation.',
  },
] as const;

export function ReUIBaseComponentsPage() {
  return (
    <section aria-labelledby="reui-base-components-heading">
      <h2 id="reui-base-components-heading" className="sr-only">
        Available ReUI base components
      </h2>
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {baseComponents.map((component) => (
          <li key={component.path}>
            <Card className="h-full">
              <CardHeader>
                <CardTitle>{component.name}</CardTitle>
                <CardDescription>{component.description}</CardDescription>
              </CardHeader>
              <CardContent>
                <code className="block overflow-x-auto rounded-md bg-muted px-3 py-2 text-sm">
                  @workspace/askolo-design-system/components/
                  {component.path}
                </code>
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}