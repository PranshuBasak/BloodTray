import type { MDXComponents } from "mdx/types";
import { learnComponents } from "@/components/learn/mdx";
import { ghUrl } from "@/lib/learn/course";

/** The tags of content/learn/*.mdx. A `gh:<path>` link points at a file of the repository. */
const components: MDXComponents = {
  ...learnComponents,
  a: ({ href = "", children, ...rest }) => {
    const out = href.startsWith("gh:") ? ghUrl(href) : href;
    const away = /^https?:/.test(out);
    return (
      <a href={out} {...(away && { target: "_blank", rel: "noopener noreferrer" })} {...rest}>
        {children}
      </a>
    );
  },
};

export function useMDXComponents(): MDXComponents {
  return components;
}
