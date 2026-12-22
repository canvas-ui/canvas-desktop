import { ArrowRightLeft, Folders, Layers, Settings2, Wrench } from 'lucide-react';
import { Switcher } from '../../shell/Switcher';
import { stage } from '../../shell/native';
import type { DesktopServices } from '../../shell/integration';
import { ResizeEdges, WindowControls, useWindowChrome } from '../../shell/chrome';
import './main-menu.css';

export function MainMenu(services: DesktopServices) {
  const { store, state, scope, report } = services;
  const chrome = useWindowChrome(report);
  const expanded = state.menu === 'm1' || state.menu === 'm2';
  const compact = !expanded && !stage;
  const show = () => store.dispatch({ type: 'menu', mode: 'show' });
  return <section className={`mm-container${compact ? ' mm-compact' : ''}`} aria-label="Canvas navigator">
    <ResizeEdges chrome={chrome}/>
    <header className="mm-native-chrome" onPointerDown={chrome.drag} onDoubleClick={e => { if (e.target === e.currentTarget) chrome.toggleMaximize(); }}>
      <button className="ds-icon-button mm-logo" aria-label="Navigate contexts" title="Navigate contexts · Alt+Left" onClick={show}><Folders size={18}/></button>
      {!compact && <strong>Canvas</strong>}
      {scope && <button className="ds-icon-button" aria-label="Workspaces" title="Workspaces" onClick={() => store.dispatch({type:'preferences',patch:{menu:'m1'}})}><Layers size={15}/></button>}
      {state.previous && <button className="ds-icon-button" aria-label="Previous context" title={state.previous.path + ' · Alt+Right'} onClick={() => store.dispatch({type:'navigate',scope:state.previous!})}><ArrowRightLeft size={15}/></button>}
      {scope && <button className="ds-icon-button" title="Toolbox" aria-label="Open toolbox" onClick={() => store.dispatch({type:'toggle-toolbox'})}><Wrench size={15}/></button>}
      <button className="ds-icon-button" aria-label="Desktop settings" title="Desktop settings" onClick={() => {
        if (compact) show();
        services.settings();
      }}><Settings2 size={15}/></button>
      {!compact && <WindowControls chrome={chrome} close="hide"/>}
    </header>
    <Switcher {...services}/>
  </section>;
}
