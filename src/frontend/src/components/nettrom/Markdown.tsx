import ReactMarkdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import rehypeRaw from "rehype-raw";
import rehypeSanitize from "rehype-sanitize";

import type { Options } from "react-markdown";
import Link from "next/link";

export default function Markdown({
  content,
  allowHtml = false,
}: {
  content: string;
  allowHtml?: boolean;
}) {
  return (
    <ReactMarkdown
      rehypePlugins={
        allowHtml
          ? [rehypeRaw, rehypeSanitize, rehypeHighlight]
          : [rehypeHighlight]
      }
      className="w-full [&_pre]:whitespace-pre-wrap [&_pre]:break-words"
      components={components}
    >
      {content}
    </ReactMarkdown>
  );
}

type ComponentTag = {
  [key: string]: any;
};

function isExternalLink(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

const components: Options["components"] = {
  a: ({ href, children, ...other }: ComponentTag) => {
    if (typeof href !== "string" || !href) {
      return <span className="text-web-title">{children}</span>;
    }

    const linkProps = isExternalLink(href)
      ? { target: "_blank", rel: "noopener noreferrer" }
      : {};

    return (
      <Link
        {...linkProps}
        href={href}
        className={"text-web-title hover:text-web-titleLighter"}
        {...other}
      >
        {children}
      </Link>
    );
  },
};
