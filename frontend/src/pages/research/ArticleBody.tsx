import { Fragment } from 'react';
import { useT } from '../../i18n';
import { AppLink } from '../../routing/AppLink';
import type { RouteParams } from '../../routing/routes';
import type { Block, Inline, Lang } from '../../timeline/contract';
import { entryHref, entryKindKey } from '../../timeline/format/entries';
import { verseRangeHref } from '../../timeline/format/verses';

export function ArticleBody({ blocks, params, lang, ambiguous }: {
   blocks: readonly Block[]; params: RouteParams; lang: Lang; ambiguous?: ReadonlySet<string>;
}): React.ReactElement {
   const t = useT();
   function inlines(nodes: Inline[]): React.ReactNode {
      return nodes.map((node, i) => {
         if (typeof node === 'string') return node;
         switch (node.type) {
            case 'emphasis': return <em key={i}>{inlines(node.children)}</em>;
            case 'strong': return <strong key={i}>{inlines(node.children)}</strong>;
            case 'code': return <code key={i}>{node.text}</code>;
            case 'break': return <br key={i} />;
            case 'link': return <Fragment key={i}><a href={node.href} target="_blank" rel="noreferrer">
               {inlines(node.children)}</a> [{node.host}]</Fragment>;
            case 'entry': return <AppLink key={i} href={entryHref(node.id, node.kind, params)}>
               {inlines(node.children)}{ambiguous?.has(node.id) && ` (${t(entryKindKey(node.kind))})`}
            </AppLink>;
            case 'verse': return <AppLink key={i} href={verseRangeHref(node.refs[0], params)}>{inlines(node.children)}</AppLink>;
         }
      });
   }

   function renderBlock(block: Block, i: number): React.ReactElement {
      switch (block.type) {
         case 'heading': {
            const Heading = `h${block.level}` as const;
            return <Heading key={i} id={block.anchor}>{inlines(block.children)}</Heading>;
         }
         case 'paragraph': return <p key={i}>{inlines(block.children)}</p>;
         case 'rule': return <hr key={i} />;
         case 'quote': return <blockquote key={i}>{block.children.map(renderBlock)}</blockquote>;
         case 'list': {
            const items = block.items.map((item, j) => <li key={j}>{item.map(renderBlock)}</li>);
            return block.ordered ? <ol key={i} start={block.start ?? undefined}>{items}</ol> : <ul key={i}>{items}</ul>;
         }
         case 'table': {
            const cells = (row: Inline[][], Cell: 'th' | 'td') => row.map((cell, j) =>
               <Cell key={j} style={{ textAlign: block.align[j] ?? undefined }}>{inlines(cell)}</Cell>);
            return <div key={i} className="research-table"><table>
               <thead><tr>{cells(block.head, 'th')}</tr></thead>
               <tbody>{block.rows.map((row, j) => <tr key={j}>{cells(row, 'td')}</tr>)}</tbody>
            </table></div>;
         }
      }
   }

   return <div className="md" lang={lang}>{blocks.map(renderBlock)}</div>;
}
