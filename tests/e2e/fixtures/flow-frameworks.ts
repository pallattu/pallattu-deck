import React, { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createApp, h, reactive } from 'vue';
import 'zone.js';
import '@angular/compiler';
import { ElementRef, NgZone } from '@angular/core';
import type { PallattuFlow } from '@pallattu/flow';
import type { PallattuFlowEditor } from '@pallattu/flow/editor';
import { registerPallattuFlowElement } from '../../../packages/flow/src/web-component.js';
import { registerPallattuFlowEditorElement } from '../../../packages/flow/src/entries/editor.js';
import { PallattuFlowView as ReactFlowView } from '../../../packages/react/src/flow.js';
import { PallattuFlowView as VueFlowView } from '../../../packages/vue/src/flow.js';
import { PallattuFlowComponent } from '../../../packages/angular/src/flow.js';
import { pallattuFlow } from '../../../packages/svelte/src/flow.js';

export async function runFlowFrameworkLifecycleCheck(): Promise<{
  react: Record<string, unknown>;
  vue: Record<string, unknown>;
  angular: Record<string, unknown>;
  svelte: Record<string, unknown>;
  wc: Record<string, unknown>;
}> {
  registerPallattuFlowElement();
  registerPallattuFlowEditorElement();

  const flush = () => new Promise<void>((r) => setTimeout(r, 40));

  const baseNodes = [
    { id: 'n1', label: 'Origin', x: 40, y: 60 },
    { id: 'n2', label: 'Target', x: 260, y: 60 },
  ];
  const baseEdges = [{ id: 'e1', sourceNodeId: 'n1', targetNodeId: 'n2', label: 'link' }];
  const seqSpec = {
    participants: [
      { id: 'a', label: 'Client' },
      { id: 'b', label: 'Server' },
    ],
    messages: [{ id: 'm1', from: 'a', to: 'b', label: 'GET /data' }],
  };

  // 1. React wrapper (StrictMode)
  const reactHost = document.createElement('div');
  reactHost.style.width = '640px';
  reactHost.style.height = '260px';
  document.body.appendChild(reactHost);
  const reactRef = React.createRef<PallattuFlow | null>();
  let reactCb1 = 0;
  let reactCb2 = 0;
  const reactRoot = createRoot(reactHost);
  reactRoot.render(
    React.createElement(
      StrictMode,
      null,
      React.createElement(ReactFlowView, {
        ref: reactRef,
        nodes: baseNodes,
        edges: baseEdges,
        theme: 'light',
        onChange: () => {
          reactCb1 += 1;
        },
      })
    )
  );
  await flush();
  reactRef.current!.updateNode('n1', { x: 112 });
  reactRef.current!.selectNodes(['n1']);
  const reactEditedX = reactRef.current!.getState().nodes.find((n) => n.id === 'n1')!.x;
  reactRoot.render(
    React.createElement(
      StrictMode,
      null,
      React.createElement(ReactFlowView, {
        ref: reactRef,
        nodes: baseNodes,
        edges: baseEdges,
        theme: 'dark',
        onChange: () => {
          reactCb2 += 1;
        },
      })
    )
  );
  await flush();
  const reactAfterTheme = {
    x: reactRef.current!.getState().nodes.find((n) => n.id === 'n1')!.x,
    sel: reactRef.current!.getState().selectedNodeIds,
    canUndo: reactRef.current!.getState().canUndo,
    theme: reactHost.querySelector<HTMLElement>('.pf-root')?.dataset.theme,
  };
  reactRef.current!.updateNode('n1', { x: 144 });
  const reactCbCounts = { cb1: reactCb1, cb2: reactCb2 };
  reactRoot.render(
    React.createElement(
      StrictMode,
      null,
      React.createElement(ReactFlowView, {
        ref: reactRef,
        nodes: [],
        edges: [],
        sequence: seqSpec,
      })
    )
  );
  await flush();
  const reactHasSeq = reactHost.querySelectorAll('.pf-seq-lifeline, .pf-seq-actor').length > 0;
  reactRoot.render(
    React.createElement(
      StrictMode,
      null,
      React.createElement(ReactFlowView, {
        ref: reactRef,
        nodes: baseNodes,
        edges: baseEdges,
      })
    )
  );
  await flush();
  const reactAfterSwitch = {
    seqGone: reactHost.querySelectorAll('.pf-seq-lifeline, .pf-seq-actor').length === 0,
    ordinaryCards: reactHost.querySelectorAll('.pf-node').length,
  };
  reactRoot.unmount();
  await flush();
  const reactCleaned = reactHost.children.length === 0;

  // 2. Vue 3 wrapper
  const vueHost = document.createElement('div');
  vueHost.style.width = '640px';
  vueHost.style.height = '260px';
  document.body.appendChild(vueHost);
  let vueCb2 = 0;
  const vueState = reactive({
    options: {
      nodes: baseNodes,
      edges: baseEdges,
      theme: 'light' as const,
      onChange: () => {},
    } as Record<string, unknown>,
  });
  let vueCompRef: { getInstance: () => PallattuFlow | null } | null = null;
  const vueApp = createApp({
    render() {
      return h(VueFlowView, {
        ref: (r: unknown) => {
          vueCompRef = r as typeof vueCompRef;
        },
        options: vueState.options as never,
      });
    },
  });
  vueApp.mount(vueHost);
  await flush();
  const vueInst = vueCompRef!.getInstance()!;
  vueInst.updateNode('n1', { x: 128 });
  vueInst.selectNodes(['n2']);
  vueState.options = {
    nodes: baseNodes,
    edges: baseEdges,
    theme: 'dark',
    onChange: () => {
      vueCb2 += 1;
    },
  };
  await flush();
  const vueAfterTheme = {
    x: vueInst.getState().nodes.find((n) => n.id === 'n1')!.x,
    sel: vueInst.getState().selectedNodeIds,
    canUndo: vueInst.getState().canUndo,
    theme: vueHost.querySelector<HTMLElement>('.pf-root')?.dataset.theme,
  };
  vueInst.updateNode('n1', { x: 160 });
  vueState.options = { nodes: [], edges: [], sequence: seqSpec };
  await flush();
  const vueHasSeq = vueHost.querySelectorAll('.pf-seq-lifeline, .pf-seq-actor').length > 0;
  vueState.options = { nodes: baseNodes, edges: baseEdges };
  await flush();
  const vueAfterSwitch = {
    seqGone: vueHost.querySelectorAll('.pf-seq-lifeline, .pf-seq-actor').length === 0,
    ordinaryCards: vueHost.querySelectorAll('.pf-node').length,
  };
  vueApp.unmount();
  const vueCleaned = vueHost.children.length === 0;

  // 3. Angular wrapper
  const ngHost = document.createElement('div');
  ngHost.style.width = '640px';
  ngHost.style.height = '260px';
  document.body.appendChild(ngHost);
  const ngComp = new PallattuFlowComponent(new NgZone({ enableLongStackTrace: false }));
  ngComp.hostRef = new ElementRef(ngHost);
  let ngCb2 = 0;
  ngComp.options = { nodes: baseNodes, edges: baseEdges, theme: 'light', onChange: () => {} };
  ngComp.ngAfterViewInit();
  const ngInst = ngComp.getInstance()!;
  ngInst.updateNode('n1', { x: 96 });
  ngInst.selectNodes(['n1']);
  ngComp.options = {
    nodes: baseNodes,
    edges: baseEdges,
    theme: 'dark',
    onChange: () => {
      ngCb2 += 1;
    },
  };
  ngComp.ngOnChanges();
  const ngAfterTheme = {
    x: ngInst.getState().nodes.find((n) => n.id === 'n1')!.x,
    sel: ngInst.getState().selectedNodeIds,
    canUndo: ngInst.getState().canUndo,
    theme: ngHost.querySelector<HTMLElement>('.pf-root')?.dataset.theme,
  };
  ngInst.updateNode('n1', { x: 140 });
  ngComp.options = { nodes: [], edges: [], sequence: seqSpec };
  ngComp.ngOnChanges();
  const ngHasSeq = ngHost.querySelectorAll('.pf-seq-lifeline, .pf-seq-actor').length > 0;
  ngComp.options = { nodes: baseNodes, edges: baseEdges };
  ngComp.ngOnChanges();
  const ngAfterSwitch = {
    seqGone: ngHost.querySelectorAll('.pf-seq-lifeline, .pf-seq-actor').length === 0,
    ordinaryCards: ngHost.querySelectorAll('.pf-node').length,
  };
  ngComp.ngOnDestroy();
  const ngCleaned = ngHost.children.length === 0;

  // 4. Svelte action
  const svHost = document.createElement('div');
  svHost.style.width = '640px';
  svHost.style.height = '260px';
  document.body.appendChild(svHost);
  let svInst: PallattuFlow | null = null;
  let svCb2 = 0;
  const svAction = pallattuFlow(svHost, {
    nodes: baseNodes,
    edges: baseEdges,
    theme: 'light',
    onInstance: (i) => {
      svInst = i;
    },
  });
  svInst!.updateNode('n1', { x: 112 });
  svInst!.selectNodes(['n2']);
  svAction.update!({
    nodes: baseNodes,
    edges: baseEdges,
    theme: 'dark',
    onChange: () => {
      svCb2 += 1;
    },
  });
  const svAfterTheme = {
    x: svInst!.getState().nodes.find((n) => n.id === 'n1')!.x,
    sel: svInst!.getState().selectedNodeIds,
    canUndo: svInst!.getState().canUndo,
    theme: svHost.querySelector<HTMLElement>('.pf-root')?.dataset.theme,
  };
  svInst!.updateNode('n1', { x: 144 });
  svAction.update!({ nodes: [], edges: [], sequence: seqSpec });
  const svHasSeq = svHost.querySelectorAll('.pf-seq-lifeline, .pf-seq-actor').length > 0;
  svAction.update!({ nodes: baseNodes, edges: baseEdges });
  const svAfterSwitch = {
    seqGone: svHost.querySelectorAll('.pf-seq-lifeline, .pf-seq-actor').length === 0,
    ordinaryCards: svHost.querySelectorAll('.pf-node').length,
  };
  svAction.destroy!();
  const svCleaned = svHost.children.length === 0 && svInst === null;

  // 5. <pallattu-flow> & <pallattu-flow-editor> detach & reconnect preservation
  const wc = document.createElement('pallattu-flow') as HTMLElement & {
    options: Record<string, unknown>;
    flow: PallattuFlow | null;
  };
  wc.style.width = '640px';
  wc.style.height = '240px';
  wc.options = { nodes: baseNodes, edges: baseEdges };
  document.body.appendChild(wc);
  wc.flow!.updateNode('n1', { x: 192 });
  wc.flow!.selectNodes(['n1']);
  wc.remove();
  document.body.appendChild(wc);
  const wcPreservedX = wc.flow!.getState().nodes.find((n) => n.id === 'n1')!.x;
  const wcPreservedSel = wc.flow!.getState().selectedNodeIds;
  wc.options = { nodes: [], edges: [], sequence: seqSpec };
  wc.remove();
  document.body.appendChild(wc);
  const wcReconnectedSeq = wc.querySelectorAll('.pf-seq-lifeline, .pf-seq-actor').length > 0;
  wc.remove();

  const wcEd = document.createElement('pallattu-flow-editor') as HTMLElement & {
    options: Record<string, unknown>;
    editor: PallattuFlowEditor | null;
  };
  wcEd.style.width = '800px';
  wcEd.style.height = '500px';
  wcEd.options = { initialDsl: 'flow LR\na(Alpha) --> b(Beta)' };
  document.body.appendChild(wcEd);
  wcEd.editor!.getFlow().updateNode('a', { x: 176 });
  wcEd.remove();
  document.body.appendChild(wcEd);
  const wcEdPreservedX = wcEd.editor!.getState().nodes.find((n) => n.id === 'a')!.x;
  wcEd.remove();

  reactHost.remove();
  vueHost.remove();
  ngHost.remove();
  svHost.remove();

  return {
    react: { reactEditedX, reactAfterTheme, reactCbCounts, reactHasSeq, reactAfterSwitch, reactCleaned },
    vue: { vueAfterTheme, vueCb2, vueHasSeq, vueAfterSwitch, vueCleaned },
    angular: { ngAfterTheme, ngCb2, ngHasSeq, ngAfterSwitch, ngCleaned },
    svelte: { svAfterTheme, svCb2, svHasSeq, svAfterSwitch, svCleaned },
    wc: { wcPreservedX, wcPreservedSel, wcReconnectedSeq, wcEdPreservedX },
  };
}
