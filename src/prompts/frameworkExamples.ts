export const SYNTAX_REFERENCES: Record<string, string> = {
  react: `- Components: export default function Name() { return (<div>...</div>); }
- State: const [x, setX] = useState(0)
- Derived: const y = useMemo(() => x * 2, [x])
- Events: onClick={handler}, onChange={handler}, onSubmit={handler}
- Props: function Name({ prop1, prop2 }: Props)
- Templates: {condition && <div />}, {items.map(i => <Item key={i.id} />)}
- Casing: PascalCase components, camelCase variables/functions`,

  vue: `- Components: <template>...</template> + <script setup lang="ts">...</script>
- State: const x = ref(0), const obj = reactive({})
- Derived: const y = computed(() => x.value * 2)
- Events: @click="handler", @change="handler", @submit.prevent="handler"
- Props: const props = defineProps<{ prop1: string }>()
- Templates: v-if="condition", v-for="item in items" :key="item.id"
- Casing: PascalCase components, kebab-case in templates`,

  svelte: `- Components: .svelte files with <script lang="ts"> + markup
- State: let x = $state(0) — NOT $: x = value (Svelte 4 syntax)
- Derived: let y = $derived(x * 2) — NOT $: y = x * 2
- Events: onclick={handler} — NOT on:click (deprecated in Svelte 5)
- Props: let { prop1, prop2 }: Props = $props() — NOT export let
- Templates: {#if condition}...{/if}, {#each items as item}...{/each}
- Links: <button> for actions, <a href="/path"> for navigation — NOT href="#"
- Casing: PascalCase components, camelCase variables`,

  angular: `- Components: @Component({ standalone: true, selector: 'app-x', template: '...' })
- State: signals with value = signal(0) or class properties
- Derived: computed(() => x() * 2)
- Events: (click)="handler()", (change)="handler()", (submit)="handler()"
- Props: @Input() propName: string
- Templates: *ngIf="condition", *ngFor="let item of items; trackBy: trackFn"
- Casing: PascalCase components, kebab-case selectors, camelCase methods`,

  flutter: `- Components: StatelessWidget/StatefulWidget with build(BuildContext) method
- State: StatefulWidget + setState(() { x = newValue; })
- Derived: Computed in build() method from state
- Events: onTap: () { }, onChanged: (value) { }
- Props: Constructor parameters: const MyWidget({super.key, required this.prop})
- Templates: Column(children: [...]), Row(children: [...])
- Casing: PascalCase widgets/classes, camelCase variables/methods`,

  swiftui: `- Components: struct Name: View { var body: some View { ... } }
- State: @State var x = 0, @Binding var prop: Type
- Derived: Computed properties: var y: Int { x * 2 }
- Events: .onTapGesture { }, .onChange(of: x) { newValue in }
- Props: Struct properties passed via initializer: Name(prop: value)
- Templates: VStack { ... }, HStack { ... }, List { ... }
- Casing: PascalCase types, camelCase properties`,

  compose: `- Components: @Composable fun Name() { ... }
- State: var x by remember { mutableStateOf(0) }
- Derived: val y = remember(x) { x * 2 }
- Events: Modifier.clickable { }, Modifier.onTextChanged { }
- Props: Function parameters: @Composable fun Name(prop: String)
- Templates: Column { ... }, Row { ... }, LazyColumn { ... }
- Casing: PascalCase composables, camelCase variables`,

  generic: `- Follow the PROJECT RULES and CODE DESIGN CONVENTIONS for all syntax patterns
- Use the file extensions and patterns specified in PROJECT RULES
- Follow the naming conventions specified in PROJECT RULES
- Use the state management and event patterns specified in PROJECT RULES`,
};

export const FRAMEWORK_RULES: Record<string, string> = {
  react: `- Use React 19 function components with TypeScript
- Style with the approach specified in PROJECT RULES (default: Tailwind classes)
- Use hooks for state and side effects`,

  vue: `- Use Vue 3 Composition API with <script setup lang="ts">
- Style with the approach specified in PROJECT RULES (default: Tailwind classes)`,

  svelte: `- Use Svelte 5 with runes ($state, $derived, $effect)
- Style with the approach specified in PROJECT RULES (default: Tailwind classes)
- Do NOT use Svelte 4 syntax (on:click, export let, $:)`,

  angular: `- Use Angular 17+ standalone components with TypeScript
- Style with the approach specified in PROJECT RULES`,

  flutter: `- Use Flutter 3+ with Dart
- Style with the approach specified in PROJECT RULES
- Use Material 3 components where appropriate`,

  swiftui: `- Use SwiftUI for iOS 17+
- Style with the approach specified in PROJECT RULES`,

  compose: `- Use Jetpack Compose with Kotlin
- Use Material 3 components where appropriate`,

  generic: `- Follow the PROJECT RULES section for all framework-specific conventions`,
};

export function detectFramework(projectContext: string): string {
  const lower = projectContext.toLowerCase();

  if (lower.includes('react')) return 'react';
  if (lower.includes('vue')) return 'vue';
  if (lower.includes('svelte')) return 'svelte';
  if (lower.includes('angular')) return 'angular';
  if (lower.includes('flutter') || lower.includes('dart')) return 'flutter';
  if (lower.includes('swiftui') || lower.includes('swift')) return 'swiftui';
  if (lower.includes('compose') || lower.includes('kotlin')) return 'compose';

  return 'react';
}
