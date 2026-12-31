import { Clock } from "@/components/clock";
import { Mark } from "@/components/mark";
import { Button } from "@/components/ui/button";

const LINKS = [
  ["/#kinds", "What it does"],
  ["/#local", "Your PC"],
  ["/#numbers", "Numbers"],
  ["/#tools", "All tools"],
  ["/compare", "Compare"],
  ["/learn", "Learn"],
  ["/about", "About"],
] as const;

/** The page's navigation: a taskbar with the light that the page is about beside its clock. */
export function Taskbar() {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-50 flex h-(--bar) items-center gap-2 border-t border-border bg-card/95 px-3 backdrop-blur-md sm:px-4"
    >
      <a href="/#top" className="flex h-10 items-center gap-2.5 rounded-lg px-2 font-semibold hover:bg-foreground/8">
        <Mark className="size-5" />
        BloodTray
      </a>
      <ul className="mx-auto hidden items-center gap-1 lg:flex">
        {LINKS.map(([href, name]) => (
          <li key={href}>
            <a
              href={href}
              className="taskbar-link relative flex h-10 items-center rounded-lg px-2.5 text-sm whitespace-nowrap text-muted-foreground xl:px-3.5 hover:bg-foreground/8 hover:text-foreground"
            >
              {name}
            </a>
          </li>
        ))}
      </ul>
      <div className="ml-auto flex items-center gap-3 lg:ml-0">
        <Button asChild className="h-9 px-4 font-semibold">
          <a href="/#download" data-track="cta_click">Download</a>
        </Button>
        <a id="light" href="/#opens" aria-label="See BloodTray open" className="grid size-9 place-items-center rounded-lg text-primary hover:bg-foreground/8">
          <Mark className="light size-5" />
        </a>
        <Clock />
      </div>
    </nav>
  );
}
