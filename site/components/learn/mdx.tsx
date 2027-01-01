import type { MDXComponents } from "mdx/types";
import { Callout } from "./callout";
import { Predict } from "./predict";
import { Check, Quiz } from "./quiz";
import { Step } from "./step";
import { Task } from "./task";
import { visuals } from "./viz";

/** What every file in content/learn can use (registered in mdx-components.tsx). */
export const learnComponents: MDXComponents = { Step, Check, Predict, Quiz, Task, Callout, ...visuals };
