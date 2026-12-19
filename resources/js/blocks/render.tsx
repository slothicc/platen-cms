import type { ComponentType, ReactNode } from 'react';

import Button from './button/Block';
import Container from './container/Block';
import type { BlockComponentProps } from './define';
import Divider from './divider/Block';
import type { PreparedBlock } from './document';
import Embed from './embed/Block';
import Grid from './grid/Block';
import Heading from './heading/Block';
import Icon from './icon/Block';
import Layer from './layer/Block';
import Media from './media/Block';
import Pattern from './pattern/Block';
import Section from './section/Block';
import Shape from './shape/Block';
import Spacer from './spacer/Block';
import Stack from './stack/Block';
import Text from './text/Block';

// Each component is only ever given props its own schema has parsed.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const components: Record<string, ComponentType<BlockComponentProps<any>>> = {
    section: Section,
    container: Container,
    stack: Stack,
    grid: Grid,
    layer: Layer,
    spacer: Spacer,
    divider: Divider,
    heading: Heading,
    text: Text,
    media: Media,
    button: Button,
    icon: Icon,
    shape: Shape,
    embed: Embed,
    pattern: Pattern,
};

/** Lets the editor replace how a block renders, such as with an inline editor. `undefined` keeps the default. */
export type BlockOverride = (block: PreparedBlock) => ReactNode | undefined;

export function blockComponent(type: string) {
    return components[type];
}

export function BlockTree({ blocks, override }: { blocks: PreparedBlock[]; override?: BlockOverride }) {
    return blocks.map((block) => <RenderBlock key={block.id} block={block} override={override} />);
}

function RenderBlock({ block, override }: { block: PreparedBlock; override?: BlockOverride }) {
    const custom = override?.(block);
    if (custom !== undefined) {
        return custom;
    }

    const Component = components[block.type];

    if (block.problem || !Component) {
        return (
            <div className="pb-placeholder" data-block={block.id}>
                {block.problem ?? `No component for “${block.type}”`}
            </div>
        );
    }

    return (
        <Component
            props={block.props}
            attributes={{
                'data-block': block.id,
                className: `pb-${block.type}`,
                id: block.anchor,
                'data-effect': block.effects?.join(' '),
            }}
        >
            {block.children.length > 0 && <BlockTree blocks={block.children} override={override} />}
        </Component>
    );
}
