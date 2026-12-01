import { memo, type ComponentProps, type ReactNode } from "react";
import Markdown from "react-markdown";
import { splitMarkdown } from "@/lib/chat-outline";

type MarkdownMessageProps = {
  messageId: string;
  content: string;
};

type WithNode<T> = T & { node?: unknown };

export const MarkdownMessage = memo(function MarkdownMessage({ messageId, content }: MarkdownMessageProps) {
  const blocks = splitMarkdown(messageId, content);

  return (
    <div className="max-w-none text-foreground">
      {blocks.map((block, index) =>
        block.type === "heading" ? (
          <MarkdownHeading key={block.id} level={block.level} id={block.id} text={block.text} />
        ) : (
          <Markdown key={`${messageId}-text-${index}`} skipHtml urlTransform={safeUrl} components={bodyComponents}>
            {block.text}
          </Markdown>
        ),
      )}
    </div>
  );
});

function MarkdownHeading({ level, id, text }: { level: 1 | 2 | 3; id: string; text: string }) {
  const Tag = level === 1 ? "h2" : level === 2 ? "h3" : "h4";
  const className =
    level === 3
      ? "mt-3 mb-1 scroll-mt-3 text-base leading-6 font-semibold first:mt-0"
      : "mt-4 mb-1 scroll-mt-3 text-lg leading-7 font-semibold first:mt-0";

  return (
    <Tag id={id} className={className}>
      <Markdown skipHtml urlTransform={safeUrl} components={inlineComponents}>
        {text}
      </Markdown>
    </Tag>
  );
}

const bodyComponents = {
  h4: (props: WithNode<ComponentProps<"h4">>) => <MinorHeading {...omitNode(props)} />,
  h5: (props: WithNode<ComponentProps<"h5">>) => <MinorHeading {...omitNode(props)} />,
  h6: (props: WithNode<ComponentProps<"h6">>) => <MinorHeading {...omitNode(props)} />,
  p: (props: WithNode<ComponentProps<"p">>) => (
    <p className="my-1.5 text-xs leading-5 text-foreground/90" {...omitNode(props)} />
  ),
  ul: (props: WithNode<ComponentProps<"ul">>) => (
    <ul className="my-1.5 list-disc space-y-1 pl-4 text-xs leading-5" {...omitNode(props)} />
  ),
  ol: (props: WithNode<ComponentProps<"ol">>) => (
    <ol className="my-1.5 list-decimal space-y-1 pl-4 text-xs leading-5" {...omitNode(props)} />
  ),
  li: (props: WithNode<ComponentProps<"li">>) => (
    <li className="text-xs leading-5" {...omitNode(props)} />
  ),
  strong: (props: WithNode<ComponentProps<"strong">>) => (
    <strong className="font-semibold" {...omitNode(props)} />
  ),
  hr: (props: WithNode<ComponentProps<"hr">>) => (
    <hr className="my-3 border-border" {...omitNode(props)} />
  ),
  a: (props: WithNode<ComponentProps<"a">>) => (
    <a
      className="text-xs text-primary underline underline-offset-2"
      target="_blank"
      rel="noreferrer"
      {...omitNode(props)}
    />
  ),
  blockquote: (props: WithNode<ComponentProps<"blockquote">>) => (
    <blockquote
      className="my-2 border-l-2 border-border pl-3 text-xs leading-5 text-muted-foreground"
      {...omitNode(props)}
    />
  ),
  pre: (props: WithNode<ComponentProps<"pre">>) => (
    <pre className="my-2 overflow-x-auto rounded-md bg-background p-2 text-xs leading-5" {...omitNode(props)} />
  ),
  code: ({ className, ...props }: WithNode<ComponentProps<"code">>) =>
    className ? (
      <code className={className} {...omitNode(props)} />
    ) : (
      <code className="rounded bg-background px-1 py-0.5 text-xs" {...omitNode(props)} />
    ),
};

const inlineComponents = {
  p: (props: WithNode<ComponentProps<"p">>) => <span {...omitNode(props)} />,
  strong: (props: WithNode<ComponentProps<"strong">>) => (
    <strong className="font-semibold" {...omitNode(props)} />
  ),
  em: (props: WithNode<ComponentProps<"em">>) => <em {...omitNode(props)} />,
  a: (props: WithNode<ComponentProps<"a">>) => (
    <a className="underline underline-offset-2" target="_blank" rel="noreferrer" {...omitNode(props)} />
  ),
  code: (props: WithNode<ComponentProps<"code">>) => (
    <code className="rounded bg-background px-1 py-0.5 text-[0.85em]" {...omitNode(props)} />
  ),
};

function MinorHeading({ children, ...props }: ComponentProps<"h4"> & { children?: ReactNode }) {
  return (
    <p className="mt-2 mb-1 text-sm leading-5 font-medium" {...props}>
      {children}
    </p>
  );
}

function omitNode<T extends { node?: unknown }>({ node, ...props }: T) {
  return node ? props : props;
}

function safeUrl(url: string) {
  if (url.startsWith("#") || url.startsWith("/") || url.startsWith("./") || url.startsWith("../")) {
    return url;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:" || parsed.protocol === "mailto:"
      ? url
      : "";
  } catch {
    return "";
  }
}
