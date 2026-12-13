import type { ComponentType } from 'react';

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
};

export function BlockTree({ blocks }: { blocks: PreparedBlock[] }) {
    return blocks.map((block) => <RenderBlock key={block.id} block={block} />);
}

function RenderBlock({ block }: { block: PreparedBlock }) {
    const Component = components[block.type];

    if (block.problem || !Component) {
        return (
            <div className="pb-placeholder" data-block={block.id}>
                {block.problem ?? `No component for “${block.type}”`}
            </div>
        );
    }

    return (
        <Component props={block.props} attributes={{ 'data-block': block.id, className: `pb-${block.type}` }}>
            {block.children.length > 0 && <BlockTree blocks={block.children} />}
        </Component>
    );
}
