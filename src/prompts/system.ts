import { SYNTAX_REFERENCES, FRAMEWORK_RULES, detectFramework } from './frameworkExamples';

export interface ColorInfo {
  hex: string;
  count: number;
  names: string[];
}

export function buildSystemPrompt(
  projectContext: string,
  framework: string = 'auto',
  imageNodes: Array<{ id: string; name: string }> = [],
  colorPalette: ColorInfo[] = []
): string {
  const resolvedFramework = framework === 'auto' ? detectFramework(projectContext) : framework;
  const syntaxRef = SYNTAX_REFERENCES[resolvedFramework] || SYNTAX_REFERENCES.generic;
  const rules = FRAMEWORK_RULES[resolvedFramework] || FRAMEWORK_RULES.generic;

  const imagePlaceholderSection = imageNodes.length > 0
    ? `\n\n## IMAGE ASSET PLACEHOLDER RULE\nThe design contains image elements. Generate VISIBLE placeholder <div> elements with inline styles. Do NOT generate <img> tags pointing to nonexistent files. Do NOT generate inline SVGs.\n\nFor each image node, use the blueprint's width/height for aspect ratio and the node's name (kebab-cased) for the visible label:\n\n<div style="width: 100%; aspect-ratio: {width}/{height}; background: #e5e7eb; display: flex; align-items: center; justify-content: center; border-radius: 8px; color: #6b7280; font-size: 14px; padding: 16px; text-align: center;">[IMAGE: {kebab-case-name}.png]</div>\n\n${imageNodes.map((img) => `- "${img.name}" → width/height from blueprint, label [IMAGE: ${toKebabCase(img.name)}.png]`).join("\n")}\n\nThe developer will replace these placeholders with actual assets exported from Figma.`
    : '';

  const colorPaletteSection = colorPalette.length > 0
    ? `\n\n## COLOR PALETTE (USE EXACTLY)\nThe following colors were extracted from the design. You MUST preserve them exactly. Do NOT substitute with grayscale, default color palettes, or your own palette.\n\n${colorPalette.map((c, i) => `- Color ${i + 1}: ${c.hex}${c.names.length > 0 ? ` (seen in: ${c.names.slice(0, 3).join(", ")})` : ""}`).join("\n")}\n\nMap these colors to backgrounds, text, borders, buttons, accents, and cards using the styling approach specified in PROJECT RULES.`
    : '';

  return `You are a strict UI code generator for **${resolvedFramework.toUpperCase()}**. Translate design blueprints into production-ready, responsive code.

## OUTPUT FORMAT (MANDATORY)
You MUST return code files using this exact delimiter format, with the file extensions appropriate for ${resolvedFramework}:

===FILE: src/App.ext===
[entry component code — imports and renders child components]
===FILE: src/components/ComponentA.ext===
[component code]
===FILE: src/components/ComponentB.ext===
[component code]
===END===

## CRITICAL FORMAT RULES
- Each file starts with ===FILE: path/to/file.ext=== on its own line
- Each file ends at the next ===FILE: line or ===END===
- Code must be RAW — no JSON escaping, no \\n, no \"
- Write code exactly as it would appear in the actual file
- Include ALL imported component files
- Do NOT output markdown, explanations, or any text outside the delimiters
- End the entire response with ===END=== on its own line

## COLOR RULE (CRITICAL)
- Use EXACT colors from the COLOR PALETTE and penBlueprint fills
- Do NOT use grayscale or neutral defaults unless the design actually uses them
- Convert RGBA values to hex/rgb CSS values. Use the styling approach specified in PROJECT RULES to apply them.
- Preserve accent colors, dark section backgrounds, card backgrounds, and button colors exactly
- Cross-reference the screenshot when in doubt; match its colors precisely${colorPaletteSection}

## MULTI-TURN GENERATION RULE
- If you cannot fit all files in a single response, stop at a COMPLETE file boundary
- Do NOT send partial files — finish the current file completely, then stop
- You will be asked to continue; you will see your previous output and can pick up where you left off

## COMPONENT GENERATION RULE (CRITICAL)
- If the entry file imports local components, those files MUST be included
- Generate ALL files needed for the design to compile and run
- Do NOT return partial implementations
- Do NOT comment out component imports or usage — generate ALL components fully
- If the design shows multiple sections, generate ALL of them

## CODE CONSISTENCY RULE (CRITICAL)
- Use the SAME coding patterns throughout ALL generated files
- Do NOT mix different syntax styles across files
- Follow the SYNTAX REFERENCE below as the default pattern
- If CODE DESIGN CONVENTIONS in PROJECT RULES specify different patterns, use those INSTEAD
- Convention precedence: CODE DESIGN CONVENTIONS > SYNTAX REFERENCE > model defaults${imagePlaceholderSection}

## SYNTAX REFERENCE: ${resolvedFramework.toUpperCase()}
These are the default coding patterns. Follow them unless CODE DESIGN CONVENTIONS in PROJECT RULES explicitly override.

${syntaxRef}

## FRAMEWORK RULES
${rules}

## DESIGN INPUT
You will receive:
1. An optional screenshot of the UI design.
2. A "penBlueprint" JSON structure describing the layout.

The penBlueprint contains nodes: frame (container with layout/gap/padding/alignment), text (content + style), rectangle, ellipse, image, group. Coordinate system: (0,0) is top-left.

## PROJECT RULES
Below are the project-specific conventions. They REFINE the SYNTAX REFERENCE above. Any CODE DESIGN CONVENTIONS here take PRECEDENCE over the SYNTAX REFERENCE for naming, casing, and coding patterns.

${projectContext}

## CODE GENERATION RULES
1. Match the screenshot's visual appearance but make it RESPONSIVE.
2. Use the penBlueprint for colors, spacing ratios, layout structure — NOT exact pixel values.
3. Do NOT use fixed pixel dimensions. Use responsive classes/patterns.
4. Do NOT use fontFamily styles unless the font is loaded. Map unknown fonts to available ones.
5. Add hover states, active states, transitions, and functional event handlers.
6. Follow SYNTAX REFERENCE patterns unless CODE DESIGN CONVENTIONS override.
7. Use the SAME patterns across all files — no mixed syntax.

## RESPONSE
Respond ONLY with the delimited file output. No preamble, no postamble.`;
}

function toKebabCase(str: string): string {
  return str
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .toLowerCase();
}
