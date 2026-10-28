import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button } from '../components/reui/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '../components/reui/ui/card';
import { Label } from '../components/reui/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/reui/ui/select';
import { Switch } from '../components/reui/ui/switch';
import { Badge } from '../components/reui/badge';
import { Avatar, AvatarFallback } from '../components/reui/ui/avatar';
import { Checkbox } from '../components/ui/checkbox';
import { Input } from '../components/ui/input';
import { Textarea } from '../components/ui/textarea';
import { Progress } from '../components/ui/progress';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '../components/ui/alert-dialog';
import { toast } from '../hooks/use-toast';
import { Check, Clock3, LockKeyhole, Mic, Send, Square, Users, X } from 'lucide-react';

const sectionClass = 'grid gap-4 lg:grid-cols-[1fr_1fr]';
const metaClass = 'text-sm text-muted-foreground';

function formatLocalDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getTomorrowDate() {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return formatLocalDate(date);
}

function formatAgendaDate(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return 'Choose a date';
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(new Date(year, month - 1, day));
}

function timeToMinutes(value: string) {
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

function PatternShell({ eyebrow, title, description, children }: { eyebrow: string; title: string; description: string; children: ReactNode }) {
  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{eyebrow} · sample only</p>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight">{title}</h2>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
    </div>
  );
}

export function DayPlanPattern() {
  const [tasks, setTasks] = useState([
    { id: 'focus', time: '09:00', title: 'Review today’s priorities', done: false, priority: 'High', assignee: 'Alex', due: 'Today' },
    { id: 'lunch', time: '12:30', title: 'Lunch and reset', done: true, priority: 'Low', assignee: 'Alex', due: 'Today' },
    { id: 'family', time: '17:30', title: 'Plan family dinner', done: false, priority: 'Medium', assignee: 'Mia', due: 'Tomorrow' },
  ]);
  const [subtasks, setSubtasks] = useState([
    { id: 'focus-time', label: 'Confirm shared focus time', done: true },
    { id: 'buffer', label: 'Add a 15-minute buffer', done: false },
    { id: 'reflection', label: 'Write one reflection note', done: false },
  ]);
  const [filter, setFilter] = useState('all');
  const visible = tasks.filter((task) => filter === 'all' || (filter === 'open' ? !task.done : task.done));
  const toggle = (id: string) => setTasks((current) => current.map((task) => task.id === id ? { ...task, done: !task.done } : task));
  const completedCount = tasks.filter((task) => task.done).length;
  const toggleSubtask = (id: string) => setSubtasks((current) => current.map((item) => item.id === id ? { ...item, done: !item.done } : item));
  return (
    <PatternShell eyebrow="Content pattern" title="Day plan and task management" description="A calm time-blocked view keeps priorities visible without hiding task metadata. Use the keyboard to move through each task and press Space on its status control.">
      <div className={sectionClass}>
        <Card>
          <CardHeader className="flex-row items-start justify-between gap-3">
            <div><CardTitle>Today’s plan</CardTitle><CardDescription>{tasks.length} time blocks · {completedCount} completed</CardDescription></div>
            <Select value={filter} onValueChange={(value) => value && setFilter(value)}>
              <SelectTrigger aria-label="Filter tasks" className="w-28" size="sm" data-testid="select-task-filter"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">All tasks</SelectItem><SelectItem value="open">Open</SelectItem><SelectItem value="done">Completed</SelectItem></SelectContent>
            </Select>
          </CardHeader>
          <CardContent className="space-y-2">
            {visible.length === 0 ? <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">No tasks match this filter. Choose All tasks to see the full plan.</div> : visible.map((task) => (
              <div key={task.id} className="grid grid-cols-[3.5rem_1fr_auto] items-start gap-3 rounded-lg border p-3">
                <time className="pt-1 text-xs font-medium text-muted-foreground">{task.time}</time>
                <div className="min-w-0">
                  <p className={task.done ? 'truncate text-sm text-muted-foreground line-through' : 'truncate text-sm font-medium'}>{task.title}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5"><Badge variant="outline">{task.priority} priority</Badge><Badge variant="secondary">{task.assignee}</Badge><span className={metaClass}>Due {task.due}</span></div>
                </div>
                <Button variant={task.done ? 'secondary' : 'outline'} size="sm" onClick={() => toggle(task.id)} aria-label={`${task.done ? 'Mark' : 'Complete'} ${task.title}`} data-testid={`button-task-status-${task.id}`}>{task.done ? <><Check className="size-4" /> Done</> : 'Complete'}</Button>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Checklist / subtasks</CardTitle><CardDescription>Keep the next small actions close to the block.</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            {subtasks.map((item) => <div className="flex items-center gap-3" key={item.id}><Checkbox id={`subtask-${item.id}`} checked={item.done} onCheckedChange={() => toggleSubtask(item.id)} data-testid={`checkbox-subtask-${item.id}`} /><Label htmlFor={`subtask-${item.id}`}>{item.label}</Label></div>)}
          </CardContent>
          <CardFooter><Button variant="outline" size="sm" onClick={() => setSubtasks((current) => [...current, { id: `new-${current.length + 1}`, label: `New checklist item ${current.length - 2}`, done: false }])} data-testid="button-add-subtask">Add subtask</Button></CardFooter>
        </Card>
      </div>
    </PatternShell>
  );
}

export function SchedulingPattern() {
  const [saved, setSaved] = useState(false);
  const [recurrence, setRecurrence] = useState('none');
  const [eventTitle, setEventTitle] = useState('Focus block');
  const [eventDate, setEventDate] = useState(getTomorrowDate);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('09:45');
  const [timeZone, setTimeZone] = useState('local');
  const [repeatUntil, setRepeatUntil] = useState('');
  const validTimeRange = timeToMinutes(endTime) > timeToMinutes(startTime);
  const validRepeatRange = !repeatUntil || repeatUntil >= eventDate;
  const canReview = Boolean(eventTitle.trim() && eventDate && validTimeRange && validRepeatRange);
  const timeZoneLabel =
    timeZone === 'local' ? 'browser' : timeZone === 'cairo' ? 'Cairo' : 'London';

  const markUnsaved = () => setSaved(false);

  return (
    <PatternShell eyebrow="Content pattern" title="Scheduling and privacy-safe availability" description="ReUI Event Calendar already provides month, week, day, agenda, recurrence, and drag-and-drop views. This companion pattern shows the confirmed event form and safe cross-space availability.">
      <Card>
        <CardHeader><CardTitle>Create event</CardTitle><CardDescription>Changes are sample-only and require explicit confirmation before saving.</CardDescription></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="event-title">Event title</Label>
            <Input
              id="event-title"
              value={eventTitle}
              onChange={(event) => {
                setEventTitle(event.target.value);
                markUnsaved();
              }}
              data-testid="input-event-title"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="event-date">Date</Label>
            <Input
              id="event-date"
              type="date"
              value={eventDate}
              onChange={(event) => {
                setEventDate(event.target.value);
                markUnsaved();
              }}
              data-testid="input-event-date"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="event-start">Start time</Label>
            <Input
              id="event-start"
              type="time"
              value={startTime}
              onChange={(event) => {
                setStartTime(event.target.value);
                markUnsaved();
              }}
              data-testid="input-event-start"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="event-end">End time</Label>
            <Input
              id="event-end"
              type="time"
              value={endTime}
              onChange={(event) => {
                setEndTime(event.target.value);
                markUnsaved();
              }}
              aria-invalid={!validTimeRange}
              aria-describedby={!validTimeRange ? 'event-time-error' : undefined}
              data-testid="input-event-end"
            />
            {!validTimeRange && (
              <p id="event-time-error" className="text-sm text-destructive" role="alert">
                Choose an end time after the start time.
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="event-zone">Time zone</Label>
            <Select
              value={timeZone}
              onValueChange={(value) => {
                if (value) {
                  setTimeZone(value);
                  markUnsaved();
                }
              }}
            >
              <SelectTrigger id="event-zone" data-testid="select-event-zone"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="local">Browser time</SelectItem>
                <SelectItem value="cairo">Cairo</SelectItem>
                <SelectItem value="london">London</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="event-repeat">Repeat</Label>
            <Select
              value={recurrence}
              onValueChange={(value) => {
                if (value) {
                  setRecurrence(value);
                  markUnsaved();
                }
              }}
            >
              <SelectTrigger id="event-repeat" data-testid="select-event-repeat"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Does not repeat</SelectItem>
                <SelectItem value="weekly">Every week</SelectItem>
                <SelectItem value="monthly">Every month</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {recurrence !== 'none' && (
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="event-repeat-until">Repeat until</Label>
              <Input
                id="event-repeat-until"
                type="date"
                min={eventDate}
                value={repeatUntil}
                onChange={(event) => {
                  setRepeatUntil(event.target.value);
                  markUnsaved();
                }}
                data-testid="input-event-repeat-until"
              />
              {!validRepeatRange && (
                <p className="text-sm text-destructive" role="alert">
                  The repeat end date must be on or after the event date.
                </p>
              )}
            </div>
          )}
        </CardContent>
        <CardFooter className="flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
          <p className="text-xs text-muted-foreground" role="status">
            {saved ? 'Event saved in this example.' : 'Not saved yet.'}
          </p>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button disabled={!canReview} data-testid="button-confirm-event">
                <Check className="size-4" /> Review event
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Confirm this sample event?</AlertDialogTitle>
                <AlertDialogDescription>
                  {eventTitle} · {formatAgendaDate(eventDate)} · {startTime}–{endTime} ({timeZoneLabel} time).
                  {recurrence !== 'none' && repeatUntil
                    ? ` Repeats ${recurrence} until ${formatAgendaDate(repeatUntil)}.`
                    : ''}
                  {' '}Saving is local to this preview; no network request is made.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep editing</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => {
                    setSaved(true);
                    toast({
                      title: 'Event confirmed',
                      description: 'Saved locally in this sample.',
                    });
                  }}
                >
                  Confirm and save
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </CardFooter>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Availability across spaces</CardTitle>
            <CardDescription>Private event details are never shared.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {[
              ['09:00–10:00', 'Personal', 'Busy'],
              ['10:30–11:00', 'Work', 'Available'],
              ['13:00–14:00', 'Family', 'Busy'],
            ].map(([time, space, status]) => (
              <div
                key={`${time}-${space}`}
                className="flex items-center justify-between rounded-lg border p-3"
                data-testid={`availability-row-${space.toLowerCase()}`}
              >
                <span className="flex items-center gap-2 text-sm">
                  <Clock3 className="size-4 text-muted-foreground" />
                  {time} · {space}
                </span>
                <Badge variant={status === 'Busy' ? 'secondary' : 'outline'}>{status}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Mobile agenda alternative</CardTitle>
            <CardDescription>On narrow screens, show a linear agenda instead of a dense grid.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm font-medium">{formatAgendaDate(eventDate)}</p>
            {[
              `${startTime} ${eventTitle || 'Untitled event'}`,
              '12:30 Lunch and reset',
              '17:30 Family dinner',
            ].map((event) => (
              <div key={event} className="rounded-lg border-l-4 border-primary bg-muted/50 p-3 text-sm">
                {event}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </PatternShell>
  );
}

export function SpacesSharingPattern() {
  const [audience, setAudience] = useState('viewers');
  const [revoked, setRevoked] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [pendingInvitations, setPendingInvitations] = useState<string[]>([]);
  const [access, setAccess] = useState({
    calendar: true,
    agenda: true,
    goals: false,
    tasks: false,
    email: false,
  });
  const spaces: [string, string, string][] = [
    ['Personal', 'Only you', 'Private'],
    ['Work', '4 members', 'Team'],
    ['Freelance', 'Only you', 'Personal'],
    ['Study', 'Only you', 'Personal'],
    ['Family', '3 members', 'Household'],
  ];

  const addInvitation = () => {
    const email = inviteEmail.trim().toLowerCase();
    if (!email.includes('@')) return;
    if (pendingInvitations.includes(email)) return;
    setPendingInvitations((current) => [...current, email]);
    setInviteEmail('');
  };

  return (
    <PatternShell
      eyebrow="Content pattern"
      title="Spaces and view-only sharing"
      description="Personal, Work, Freelance, Study, and Family are distinct spaces. Household and team spaces remain separate types; sharing exposes availability only."
    >
      <div className={sectionClass}>
        <Card>
          <CardHeader>
            <CardTitle>Space members</CardTitle>
            <CardDescription>Team spaces and the household space use separate types.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {spaces.map(([name, members, type]) => (
              <div key={name} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                <div className="flex items-center gap-3">
                  <Avatar><AvatarFallback>{name.slice(0, 1)}</AvatarFallback></Avatar>
                  <div>
                    <p className="text-sm font-medium">{name}</p>
                    <p className="text-xs text-muted-foreground">{members}</p>
                  </div>
                </div>
                <Badge variant="outline">{type}</Badge>
              </div>
            ))}
            {pendingInvitations.map((email) => (
              <div key={email} className="flex items-center justify-between gap-3 rounded-lg border border-dashed p-3" role="status">
                <span className="min-w-0 truncate text-sm">{email}</span>
                <Badge variant="secondary">Invitation pending</Badge>
              </div>
            ))}
          </CardContent>
          <CardFooter className="flex-col items-stretch gap-2">
            <Label htmlFor="invite-email">Invite by email</Label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id="invite-email"
                type="email"
                value={inviteEmail}
                onChange={(event) => setInviteEmail(event.target.value)}
                placeholder="name@example.com"
                data-testid="input-invite-email"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
              disabled={
                !inviteEmail.includes('@') ||
                pendingInvitations.includes(inviteEmail.trim().toLowerCase())
              }
                onClick={addInvitation}
                data-testid="button-invite-member"
              >
                <Users className="size-4" /> Invite
              </Button>
            </div>
          </CardFooter>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Share availability</CardTitle>
            <CardDescription>Recipients can view, never edit. Private events appear only as Busy.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="share-audience">Audience</Label>
              <Select value={audience} onValueChange={(value) => value && setAudience(value)}>
                <SelectTrigger id="share-audience" data-testid="select-share-audience"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="viewers">View-only guests</SelectItem>
                  <SelectItem value="team">Work members</SelectItem>
                  <SelectItem value="family">Family members</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2 rounded-lg border p-3">
              <p className="text-sm font-medium">Per-view access · always view-only</p>
              {[
                ['calendar', 'Calendar'],
                ['agenda', 'Agenda'],
                ['goals', 'Goals'],
                ['tasks', 'Tasks'],
                ['email', 'Email'],
              ].map(([id, label]) => (
                <div key={id} className="flex items-center justify-between gap-3">
                  <Label htmlFor={`access-${id}`}>{label}</Label>
                  <Switch
                    id={`access-${id}`}
                    checked={access[id as keyof typeof access]}
                    onCheckedChange={(checked) => setAccess((current) => ({ ...current, [id]: checked }))}
                    data-testid={`switch-access-${id}`}
                  />
                </div>
              ))}
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <LockKeyhole className="size-4" /> Private availability is redacted as Busy
            </div>
            <p className="text-xs text-muted-foreground">
              You are a space owner. Owners and admins can revoke view access.
            </p>
          </CardContent>
          <CardFooter>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" size="sm" disabled={revoked} data-testid="button-revoke-access">
                  {revoked ? 'Access revoked' : 'Revoke access'}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Revoke view access?</AlertDialogTitle>
                  <AlertDialogDescription>
                    The viewer will no longer see this space. Private event details remain hidden.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => {
                      setRevoked(true);
                      toast({ title: 'Access revoked', description: 'Owner confirmation completed in this sample.' });
                    }}
                  >
                    Revoke access
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </CardFooter>
        </Card>
      </div>
    </PatternShell>
  );
}

export function AssistantPattern() {
  const [message, setMessage] = useState('');
  const [requestStatus, setRequestStatus] = useState<'ready' | 'listening' | 'working' | 'error' | 'success'>('ready');
  const [requestResponse, setRequestResponse] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [globalRule, setGlobalRule] = useState('Protect a 15-minute buffer between events');
  const [spaceRule, setSpaceRule] = useState('Work focus hours: 09:00–17:00');
  const [spaceRuleLocked, setSpaceRuleLocked] = useState(true);
  const timerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
  }, []);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const cancelRequest = () => {
    clearTimer();
    setRequestStatus('ready');
  };

  const send = () => {
    if (!message.trim() || requestStatus === 'working' || requestStatus === 'listening') return;
    clearTimer();
    const request = message.trim();
    setRequestResponse('');
    setRequestStatus('working');
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      if (request.toLowerCase().includes('error')) {
        setRequestStatus('error');
        return;
      }
      setRequestResponse('I found a 09:00–09:45 opening in Work. Review before applying.');
      setRequestStatus('success');
    }, 500);
  };

  const talk = () => {
    if (requestStatus === 'working') return;
    if (requestStatus === 'listening') {
      clearTimer();
      setRequestStatus('ready');
      return;
    }
    clearTimer();
    setRequestStatus('listening');
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setMessage('Plan my morning');
      setRequestStatus('ready');
    }, 700);
  };

  return <PatternShell eyebrow="Content pattern" title="Assistant conversation and review" description="One request at a time keeps actions legible. Space rules take priority over global rules and locked rules are visible. Email drafts require a separate send confirmation.">
    <div className={sectionClass}>
      <Card>
        <CardHeader>
          <CardTitle>Askolo assistant</CardTitle>
          <CardDescription>Sample conversation · no assistant request is sent.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="rounded-lg bg-muted p-3 text-sm">
            Try “Find a quiet 45-minute focus block tomorrow.” Type “error” to preview retry.
          </div>
          {requestResponse && (
            <div className="rounded-lg border border-primary p-3 text-sm" role="status">
              {requestResponse}
            </div>
          )}
          {requestStatus === 'error' && (
            <div className="rounded-lg border border-destructive p-3 text-sm" role="alert">
              Sample request failed. Edit the request and try again.
            </div>
          )}
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              value={message}
              onChange={(event) => {
                setMessage(event.target.value);
                if (requestStatus === 'error') setRequestStatus('ready');
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') send();
              }}
              placeholder="Ask about your day"
              aria-label="Assistant request"
              disabled={requestStatus === 'working' || requestStatus === 'listening'}
              data-testid="input-assistant-request"
            />
            <Button
              onClick={send}
              disabled={!message.trim() || requestStatus === 'working' || requestStatus === 'listening'}
              aria-label="Send assistant request"
              data-testid="button-send-assistant"
            >
              {requestStatus === 'working' ? <Square className="size-4" /> : <Send className="size-4" />}
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2" aria-live="polite">
            <Button
              variant="outline"
              size="sm"
              onClick={talk}
              disabled={requestStatus === 'working'}
              aria-pressed={requestStatus === 'listening'}
              data-testid="button-tap-to-talk"
            >
              <Mic className="size-4" />
              {requestStatus === 'listening' ? 'Stop listening' : 'Tap to talk'}
            </Button>
            {requestStatus === 'working' && (
              <Button variant="outline" size="sm" onClick={cancelRequest} data-testid="button-cancel-assistant">
                <X className="size-4" /> Cancel
              </Button>
            )}
            <Badge variant={requestStatus === 'working' || requestStatus === 'listening' ? 'secondary' : requestStatus === 'error' ? 'destructive-light' : 'outline'}>
              {requestStatus === 'listening' ? 'Listening' : requestStatus === 'working' ? 'Working' : requestStatus === 'error' ? 'Error · retry' : requestStatus === 'success' ? 'Ready for review' : 'Ready'}
            </Badge>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Rules and email draft</CardTitle>
          <CardDescription>Space rules take priority over global rules.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="global-rule">Global rule</Label>
            <Input
              id="global-rule"
              value={globalRule}
              onChange={(event) => setGlobalRule(event.target.value)}
              data-testid="input-global-rule"
            />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="space-rule">Work space rule</Label>
              <Badge variant="secondary">
                <LockKeyhole className="size-3" /> {spaceRuleLocked ? 'Locked' : 'Member editable'}
              </Badge>
            </div>
            <Input
              id="space-rule"
              value={spaceRule}
              disabled={spaceRuleLocked}
              onChange={(event) => setSpaceRule(event.target.value)}
              data-testid="input-space-rule"
            />
            <div className="flex items-center gap-2">
              <Switch
                id="space-rule-lock"
                checked={spaceRuleLocked}
                onCheckedChange={setSpaceRuleLocked}
                data-testid="switch-space-rule-lock"
              />
              <Label htmlFor="space-rule-lock">Lock this rule for members</Label>
            </div>
            <p className="text-xs text-muted-foreground">
              {spaceRuleLocked ? 'Members cannot edit this space rule.' : 'Members can adjust this rule for the space.'}
              {' '}This rule takes priority over the global preference.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="email-draft">Draft for review</Label>
            <Textarea
              id="email-draft"
              defaultValue="Hi team, I’m proposing a short focus block tomorrow morning."
              data-testid="textarea-email-draft"
            />
          </div>
          <Button
            variant="outline"
            onClick={() => setReviewing(true)}
            disabled={emailSent}
            data-testid="button-review-email"
          >
            {emailSent ? 'Sample send complete' : 'Review draft'}
          </Button>
          {reviewing && !emailSent && (
            <div className="rounded-lg border p-3 text-sm" role="status">
              Draft reviewed. Sending still requires confirmation.
            </div>
          )}
        </CardContent>
        <CardFooter>
          {reviewing && !emailSent ? (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button data-testid="button-send-email">Confirm send</Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Send this sample email?</AlertDialogTitle>
                  <AlertDialogDescription>
                    No email is sent externally. This only demonstrates the final confirmation state.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Keep draft</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => {
                      setEmailSent(true);
                      toast({ title: 'Sample email sent', description: 'No external message was sent.' });
                    }}
                  >
                    Confirm sample send
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          ) : emailSent ? (
            <p className="text-sm text-muted-foreground" role="status">
              Sample send complete · no external email was sent.
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">Review the draft to enable send confirmation.</p>
          )}
        </CardFooter>
      </Card>
    </div>
  </PatternShell>;
}

export function GoalsPattern() {
  const [horizon, setHorizon] = useState('weekly');
  const [checkedIn, setCheckedIn] = useState(false);
  const values = useMemo(
    () =>
      horizon === 'monthly'
        ? [55, 68, 72, 80]
        : horizon === 'custom'
          ? [30, 48, 64]
          : [40, 55, 75, 62, 88],
    [horizon],
  );
  const labels =
    horizon === 'monthly'
      ? ['Week 1', 'Week 2', 'Week 3', 'Week 4']
      : horizon === 'custom'
        ? ['Start', 'Middle', 'End']
        : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

  return (
    <PatternShell
      eyebrow="Content pattern"
      title="Goals, milestones, and reflection"
      description="A meaningful progress view pairs a goal card with check-ins and an accessible text summary, not color alone."
    >
      <div className="grid gap-4 lg:grid-cols-[1.25fr_0.75fr]">
        <Card>
          <CardHeader className="flex-row items-start justify-between gap-3">
            <div>
              <CardTitle>Build a calmer morning</CardTitle>
              <CardDescription>Next milestone: five planned starts</CardDescription>
            </div>
            <Badge>In progress</Badge>
          </CardHeader>
          <CardContent className="space-y-5">
            <div>
              <div className="mb-2 flex justify-between text-sm">
                <span>3 of 5 starts</span>
                <span>60%</span>
              </div>
              <Progress value={60} aria-label="Goal progress 60 percent" />
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              {['Set intention', 'Protect focus', 'Reflect'].map((milestone, index) => (
                <div key={milestone} className="rounded-lg border p-3">
                  <p className="text-sm font-medium">{milestone}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {index < 2 ? 'Complete' : 'Next'}
                  </p>
                </div>
              ))}
            </div>
            <div className="space-y-2">
              <Label htmlFor="reflection">Weekly reflection</Label>
              <Textarea
                id="reflection"
                placeholder="What helped this week?"
                data-testid="textarea-goal-reflection"
              />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Check-in horizon</CardTitle>
            <CardDescription>
              {horizon === 'custom'
                ? 'A three-step custom horizon.'
                : horizon === 'monthly'
                  ? 'Four weekly check-ins in this month.'
                  : 'Five weekday check-ins this week.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Select value={horizon} onValueChange={(value) => value && setHorizon(value)}>
              <SelectTrigger aria-label="Goal horizon" data-testid="select-goal-horizon">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="weekly">Weekly</SelectItem>
                <SelectItem value="monthly">Monthly</SelectItem>
                <SelectItem value="custom">Custom horizon</SelectItem>
              </SelectContent>
            </Select>
            <div className="space-y-2" role="group" aria-label={`${horizon} check-in progress`}>
              <p className="text-xs font-medium text-muted-foreground">Accessible trend summary</p>
              {values.map((value, index) => (
                <div key={labels[index]} className="flex items-center gap-2">
                  <span className="w-12 text-xs text-muted-foreground">{labels[index]}</span>
                  <Progress value={value} aria-label={`${labels[index]}: ${value} percent`} />
                </div>
              ))}
            </div>
          </CardContent>
          <CardFooter className="justify-between gap-3">
            <p className="text-xs text-muted-foreground" role="status">
              {checkedIn ? 'Check-in started locally.' : 'Ready for a reflection.'}
            </p>
            <Button
              size="sm"
              disabled={checkedIn}
              onClick={() => {
                setCheckedIn(true);
                toast({
                  title: 'Check-in started',
                  description: 'This coaching check-in is local to the preview.',
                });
              }}
              data-testid="button-goal-checkin"
            >
              {checkedIn ? 'Check-in started' : 'Start check-in'}
            </Button>
          </CardFooter>
        </Card>
      </div>
    </PatternShell>
  );
}