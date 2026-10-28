import { useState } from 'react';
import { FileText, Settings, User } from 'lucide-react';
import { Button } from '../../components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandDialog,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from '../../components/ui/command';

export function CommandDemo() {
  const [open, setOpen] = useState(false);
  const [lastAction, setLastAction] = useState('Choose a command');

  const runCommand = (name: string) => {
    setLastAction(`${name} selected`);
    setOpen(false);
  };

  return (
    <div className="space-y-4">
      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        trigger={<Button>Open command menu</Button>}
      >
        <Command>
          <CommandInput placeholder="Search commands…" />
          <CommandList>
            <CommandEmpty>No results found.</CommandEmpty>
            <CommandGroup heading="Suggestions">
              <CommandItem onSelect={() => runCommand('New document')}>
                <FileText aria-hidden="true" /> New document
                <CommandShortcut aria-hidden="true">Enter</CommandShortcut>
              </CommandItem>
              <CommandItem onSelect={() => runCommand('View profile')}>
                <User aria-hidden="true" /> View profile
                <CommandShortcut aria-hidden="true">Enter</CommandShortcut>
              </CommandItem>
            </CommandGroup>
            <CommandSeparator />
            <CommandGroup heading="Settings">
              <CommandItem disabled>
                <Settings aria-hidden="true" /> Team settings
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </CommandDialog>
      <p role="status" className="text-sm text-muted-foreground">
        {lastAction}
      </p>
    </div>
  );
}
