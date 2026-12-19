import button from './button/schema.ts';
import container from './container/schema.ts';
import type { BlockDefinition } from './define.ts';
import divider from './divider/schema.ts';
import embed from './embed/schema.ts';
import grid from './grid/schema.ts';
import heading from './heading/schema.ts';
import icon from './icon/schema.ts';
import layer from './layer/schema.ts';
import media from './media/schema.ts';
import pattern from './pattern/schema.ts';
import section from './section/schema.ts';
import shape from './shape/schema.ts';
import spacer from './spacer/schema.ts';
import stack from './stack/schema.ts';
import text from './text/schema.ts';

export const blockDefinitions: BlockDefinition[] = [
    section,
    container,
    stack,
    grid,
    layer,
    spacer,
    divider,
    heading,
    text,
    media,
    button,
    icon,
    shape,
    embed,
    pattern,
] as BlockDefinition[];

const byType = new Map(blockDefinitions.map((definition) => [definition.type, definition]));

export function findBlock(type: string) {
    return byType.get(type);
}
