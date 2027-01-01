// The walks through the app that the course draws: some places, and what happens in them one after the other.
// Every step names the file it is in, so that a test can see whether that is still there.

export type Place = { id: string; name: string; note: string };
export type Move = {
  /** Where it happens. */
  at: string;
  /** What is handed over, in the words of the code. */
  what: string;
  says: string;
  file: string;
};
export type Flow = { title: string; places: Place[]; moves: Move[] };

export const FLOWS = {
  turn: {
    title: "One click, from the mouse to the file",
    places: [
      { id: "window", name: "Window", note: "draw" },
      { id: "update", name: "Decisions", note: "update" },
      { id: "state", name: "State", note: "what is known" },
      { id: "outside", name: "Outside", note: "run_asks, main" },
      { id: "worker", name: "Worker", note: "its own thread" },
      { id: "disk", name: "Disk", note: "your files" },
    ],
    moves: [
      { at: "window", what: "Msg.Start", says: "You press Blur image. The button only sends a message. It doesn't know what a blur is.", file: "app/draw_job.blood" },
      { at: "update", what: "update(mut s, .Start)", says: "update takes the message and the state. It is an ordinary function: no window, no files, no clock.", file: "app/update_job.blood" },
      { at: "state", what: "s.running = .Some(…)", says: "The state now says that a job runs. The next picture of the window will show the banner because of that, not because anybody told the banner.", file: "app/state.blood" },
      { at: "outside", what: "Ask.StartJob(job)", says: "update can't start anything itself, so it returns a wish. The loop reads it and puts an order into the worker's channel.", file: "app/run_asks.blood" },
      { at: "worker", what: "engine.process_all(job, …)", says: "The worker thread takes the order. The window stays free: you can scroll, search or press Cancel.", file: "app/worker.blood" },
      { at: "disk", what: "publish(file, folder)", says: "The finished file gets a name that nothing has yet. Until this moment no half-made result had a result's name.", file: "engine/publish.blood" },
      { at: "outside", what: "JobNews.Ended(.Done(…))", says: "The worker puts its answer into a second channel. The loop finds it at its next turn, at most 50 ms later.", file: "app/worker.blood" },
      { at: "update", what: "Msg.JobDone(paths)", says: "The answer comes in through the same door as a click. That is why a test can play it without any worker.", file: "app/update_job.blood" },
      { at: "window", what: "draw(s, mut v)", says: "The window is drawn from the new state: the banner is gone, the result is there.", file: "app/draw_job.blood" },
    ],
  },
  effects: {
    title: "The same function, with the real world and with a made-up one",
    places: [
      { id: "main", name: "main", note: "provide { Host }" },
      { id: "test", name: "a test", note: "provide { fakes }" },
      { id: "code", name: "your function", note: "needs { Fs, Clock }" },
      { id: "windows", name: "Windows", note: "real files, real time" },
      { id: "fake", name: "Memory", note: "made-up files, time" },
    ],
    moves: [
      { at: "code", what: "needs { std.sys.Clock }", says: "The function says in its first line that it wants to know the time. It can't read the clock in secret: the compiler refuses that.", file: "files/scan.blood" },
      { at: "main", what: "provide { std.sys.Host }", says: "In the real program main hands out the real services, once, at the top.", file: "app/main.blood" },
      { at: "windows", what: "std.sys.Clock.now()", says: "So the call ends up at Windows.", file: "app/main.blood" },
      { at: "test", what: "provide { Pretending }", says: "A test hands out something else under the same name.", file: "record/fake_tests.blood" },
      { at: "fake", what: "the same call", says: "The same code now records a made-up screen with a made-up clock. Ten minutes pass in a moment, a graphics card disappears on demand, and nothing of your PC is touched.", file: "record/session_tests.blood" },
    ],
  },
  job: {
    title: "The life of a job",
    places: [
      { id: "check", name: "Checks", note: "option, file, name" },
      { id: "folder", name: "Work folder", note: ".bloodtray-123" },
      { id: "tool", name: "ffmpeg", note: "or a child process" },
      { id: "flag", name: "Cancel flag", note: "one number" },
      { id: "result", name: "Your folder", note: "Videos, Audio, …" },
    ],
    moves: [
      { at: "check", what: "output_name(kind, option, …)", says: "First everything that can be wrong without starting anything: an option the tool lacks, a file that is gone. Nothing has been written yet.", file: "engine/job.blood" },
      { at: "folder", what: "make_work_folder(root)", says: "The job gets a hidden folder of its own beside the results, with a random number in its name.", file: "engine/job.blood" },
      { at: "tool", what: "spawn_io(command, options)", says: "ffmpeg is started without a window and writes into that folder. What it says about errors goes into a log there.", file: "engine/run.blood" },
      { at: "flag", what: "cancel.load(.Acquire)", says: "While it works, the flag is looked at every 50 ms. Set it, and ffmpeg is ended with everything it started.", file: "engine/run.blood" },
      { at: "result", what: "Fs.link_os(file, target)", says: "Only a finished, non-empty file gets its real name. A name that is taken becomes “name (2)”. Nothing is ever replaced.", file: "engine/publish.blood" },
      { at: "folder", what: "defer remove_work_folder(work)", says: "However the job ended, the work folder goes. The line that does it was written right after the one that made it.", file: "engine/job.blood" },
    ],
  },
  pairing: {
    title: "How a phone gets in",
    places: [
      { id: "pc", name: "BloodTray", note: "link/session.blood" },
      { id: "server", name: "The server", note: "bridge.cjs in Node.js" },
      { id: "phone", name: "Your phone", note: "its browser" },
      { id: "you", name: "You", note: "six digits" },
    ],
    moves: [
      { at: "pc", what: "start the server", says: "BloodTray starts a small server for this one session. It may read its own scripts and write one folder, and it can't start other programs.", file: "link/helper.blood" },
      { at: "server", what: "https://192.168.…/#secret", says: "The server listens on one address of your home network, never on a public one. Address and secret become a QR code.", file: "assets/bridge.cjs" },
      { at: "phone", what: "scan the code", says: "The phone opens the page. The secret stands after the #, which browsers don't send, so it doesn't land in any log.", file: "assets/mobile.html" },
      { at: "you", what: "compare the digits", says: "Both screens show the same six digits. You press Allow on the PC. Whoever only stole the code stops here.", file: "app/link_draw.blood" },
      { at: "server", what: "only this phone", says: "From now on only this address may talk to the server, with limits for speed, size and number of connections.", file: "assets/bridge.cjs" },
      { at: "pc", what: "one line of JSON", says: "What the phone does arrives as lines of text. BloodTray reads each as something a stranger wrote: lengths, names and numbers are checked.", file: "link/talk.blood" },
    ],
  },
} satisfies Record<string, Flow>;

export type FlowName = keyof typeof FLOWS;
