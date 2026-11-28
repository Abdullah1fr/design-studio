'use client'

import { updateSettings, useSettings } from '@/lib/settings'
import { Card, Row, Slider, Stepper, Switch } from './ui'

export function EditorSettings() {
  const { editor: e } = useSettings()
  const set = (p: Partial<typeof e>) => updateSettings({ editor: p })
  return (
    <div className="space-y-5">
      <Card title="Saving" description="Applies to every design you edit on this device.">
        <Row title="Autosave" hint="Saves automatically after you stop editing. Off = save only with Ctrl+S.">
          <Switch label="Autosave" checked={e.autosave} onChange={(v) => set({ autosave: v })} />
        </Row>
        {e.autosave && (
          <Row title="Autosave delay" hint="How long to wait after your last change.">
            <Slider label="Autosave delay" value={e.autosaveDelay} min={1} max={30} unit=" s" onChange={(v) => set({ autosaveDelay: v })} />
          </Row>
        )}
      </Card>

      <Card title="Keyboard" description="How far the arrow keys move the selected elements.">
        <Row title="Arrow key" hint="Distance for a single press.">
          <Stepper label="arrow key distance" value={e.nudgeSmall} min={1} max={50} unit=" px" onChange={(v) => set({ nudgeSmall: v })} />
        </Row>
        <Row title="Shift + arrow key" hint="Distance for a big move.">
          <Stepper label="shift arrow distance" value={e.nudgeBig} min={1} max={200} unit=" px" onChange={(v) => set({ nudgeBig: v })} />
        </Row>
      </Card>

      <Card title="Dragging">
        <Row title="Smart guides" hint="Snap to other elements, the page edges and the center while you drag, with guide lines. Turn off for completely free movement.">
          <Switch label="Smart guides" checked={e.smartGuides} onChange={(v) => set({ smartGuides: v })} />
        </Row>
      </Card>
    </div>
  )
}
