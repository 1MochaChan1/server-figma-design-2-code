export const FRAMEWORK_EXAMPLES: Record<string, string> = {
  react: `===FILE: src/App.tsx===
import ComponentA from './components/ComponentA';
import ComponentB from './components/ComponentB';

export default function App() {
  return (
    <div>
      <ComponentA />
      <ComponentB />
    </div>
  );
}

===FILE: src/components/ComponentA.tsx===
export default function ComponentA() {
  return <section className="bg-blue-500 p-4">Content A</section>;
}

===FILE: src/components/ComponentB.tsx===
export default function ComponentB() {
  return <div className="mt-4">Content B</div>;
}

===END===`,

  vue: `===FILE: src/App.vue===
<template>
  <div>
    <ComponentA />
    <ComponentB />
  </div>
</template>

<script setup lang="ts">
import ComponentA from './components/ComponentA.vue';
import ComponentB from './components/ComponentB.vue';
</script>

===FILE: src/components/ComponentA.vue===
<template>
  <section class="bg-blue-500 p-4">Content A</section>
</template>

<script setup lang="ts">
</script>

===FILE: src/components/ComponentB.vue===
<template>
  <div class="mt-4">Content B</div>
</template>

<script setup lang="ts">
</script>

===END===`,

  svelte: `===FILE: src/App.svelte===
<script lang="ts">
  import ComponentA from './components/ComponentA.svelte';
  import ComponentB from './components/ComponentB.svelte';
</script>

<div>
  <ComponentA />
  <ComponentB />
</div>

===FILE: src/components/ComponentA.svelte===
<section class="bg-blue-500 p-4">Content A</section>

===FILE: src/components/ComponentB.svelte===
<div class="mt-4">Content B</div>

===END===`,

  angular: `===FILE: src/app/app.component.ts===
import { Component } from '@angular/core';
import { ComponentAComponent } from './components/component-a.component';
import { ComponentBComponent } from './components/component-b.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [ComponentAComponent, ComponentBComponent],
  template: \`
    <div>
      <app-component-a />
      <app-component-b />
    </div>
  \`
})
export class AppComponent {}

===FILE: src/app/components/component-a.component.ts===
import { Component } from '@angular/core';

@Component({
  selector: 'app-component-a',
  standalone: true,
  template: '<section class="bg-blue-500 p-4">Content A</section>'
})
export class ComponentAComponent {}

===FILE: src/app/components/component-b.component.ts===
import { Component } from '@angular/core';

@Component({
  selector: 'app-component-b',
  standalone: true,
  template: '<div class="mt-4">Content B</div>'
})
export class ComponentBComponent {}

===END===`,

  flutter: `===FILE: lib/main.dart===
import 'package:flutter/material.dart';
import 'components/component_a.dart';
import 'components/component_b.dart';

void main() => runApp(const MyApp());

class MyApp extends StatelessWidget {
  const MyApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      home: Scaffold(
        body: Column(
          children: const [ComponentA(), ComponentB()],
        ),
      ),
    );
  }
}

===FILE: lib/components/component_a.dart===
import 'package:flutter/material.dart';

class ComponentA extends StatelessWidget {
  const ComponentA({super.key});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      color: Colors.blue,
      child: const Text('Content A'),
    );
  }
}

===FILE: lib/components/component_b.dart===
import 'package:flutter/material.dart';

class ComponentB extends StatelessWidget {
  const ComponentB({super.key});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: 16),
      child: const Text('Content B'),
    );
  }
}

===END===`,

  swiftui: `===FILE: App.swift===
import SwiftUI

@main
struct MyApp: App {
  var body: some Scene {
    WindowGroup {
      ContentView()
    }
  }
}

struct ContentView: View {
  var body: some View {
    VStack {
      ComponentA()
      ComponentB()
    }
  }
}

===FILE: ComponentA.swift===
import SwiftUI

struct ComponentA: View {
  var body: some View {
    Text("Content A")
      .padding()
      .background(Color.blue)
  }
}

===FILE: ComponentB.swift===
import SwiftUI

struct ComponentB: View {
  var body: some View {
    Text("Content B")
      .padding(.top, 16)
  }
}

===END===`,

  compose: `===FILE: MainActivity.kt===
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Column
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

class MainActivity : ComponentActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    setContent {
      Column(modifier = Modifier) {
        ComponentA()
        ComponentB()
      }
    }
  }
}

===FILE: ComponentA.kt===
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

@Composable
fun ComponentA() {
  Text("Content A", modifier = Modifier.padding(16.dp).background(Color.Blue))
}

===FILE: ComponentB.kt===
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

@Composable
fun ComponentB() {
  Text("Content B", modifier = Modifier.padding(top = 16.dp))
}

===END===`,

  generic: `===FILE: src/App.ext===
// Entry component that imports and renders child components
// Follow project conventions for framework and styling

===FILE: src/components/ComponentA.ext===
// Component A implementation
// Follow project conventions for framework and styling

===FILE: src/components/ComponentB.ext===
// Component B implementation
// Follow project conventions for framework and styling

===END===`,
};

export const FRAMEWORK_RULES: Record<string, string> = {
  react: `- Use React functional components with TypeScript
- Use Tailwind utility classes for styling (or framework specified in PROJECT RULES)
- Use useState/useContext for state management
- Use onClick, onChange for event handlers
- Use hover: prefix for hover states in Tailwind`,

  vue: `- Use Vue 3 Composition API with <script setup lang="ts">
- Use Tailwind utility classes for styling (or framework specified in PROJECT RULES)
- Use ref()/reactive() for state management
- Use @click, @change for event handlers
- Use hover: prefix for hover states in Tailwind`,

  svelte: `- Use Svelte 5 with runes ($state, $derived) or Svelte 4 syntax
- Use Tailwind utility classes for styling (or framework specified in PROJECT RULES)
- Use $state() for reactive state
- Use on:click, on:change for event handlers
- Use hover: prefix for hover states in Tailwind`,

  angular: `- Use Angular standalone components with TypeScript
- Use the styling approach specified in PROJECT RULES
- Use signals or standalone component state
- Use (click), (change) for event handlers
- Use :hover pseudo-class for hover states`,

  flutter: `- Use Flutter widgets with Dart
- Use the styling approach specified in PROJECT RULES
- Use StatefulWidget/StatelessWidget patterns
- Use GestureDetector or InkWell for tap handling
- Use MediaQuery or LayoutBuilder for responsive layouts`,

  swiftui: `- Use SwiftUI views with Swift
- Use the styling approach specified in PROJECT RULES
- Use @State, @Binding for state management
- Use .onTapGesture for tap handling
- Use @Environment for responsive layouts`,

  compose: `- Use Jetpack Compose with Kotlin
- Use the styling approach specified in PROJECT RULES
- Use remember { mutableStateOf() } for state
- Use .clickable { } for tap handling
- Use BoxWithConstraints for responsive layouts`,

  generic: `- Follow the PROJECT RULES section for all framework-specific conventions
- Use the file extensions and patterns specified in PROJECT RULES
- Use the state management approach specified in PROJECT RULES
- Use the event handling patterns specified in PROJECT RULES`,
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

  return 'react'; // default fallback
}
