// Every drawing that the course can use, by the name of its tag.
import type { ComponentType } from "react";
import { AddressCheck } from "./address-check";
import { Amdahl } from "./amdahl";
import { CacheWalk } from "./cache-walk";
import { ClipRing } from "./clip-ring";
import { CopyFunnel } from "./copy-funnel";
import { Deadline } from "./deadline";
import { DiskTiles } from "./disk-tiles";
import { DisplayCurve } from "./display-curve";
import { EventQueue } from "./event-queue";
import { Fits } from "./fits";
import { Flow } from "./flow";
import { Lanes } from "./lanes";
import { OwnershipLab } from "./ownership-lab";
import { PacketPacer } from "./packet-pacer";
import { Race } from "./race";
import { RandomTest } from "./random-test";
import { AppTable, SpeedTable } from "./speed-table";
import { Strips } from "./strips";
import { ToolTable } from "./tool-table";
import { TwoPasses } from "./two-passes";
import { Wake } from "./wake";
import { WordTrace } from "./word-trace";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each has props of its own
export const visuals: Record<string, ComponentType<any>> = {
  AddressCheck, Amdahl, AppTable, CacheWalk, ClipRing, CopyFunnel, Deadline, DiskTiles, DisplayCurve, EventQueue, Fits, Flow, Lanes,
  OwnershipLab, PacketPacer, Race, RandomTest, SpeedTable, Strips, ToolTable, TwoPasses, Wake, WordTrace,
};
