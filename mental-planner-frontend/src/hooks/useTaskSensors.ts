import { MouseSensor, TouchSensor, useSensor, useSensors } from '@dnd-kit/core'

/** Spread onto a control inside something draggable, so that using it never picks that up. */
export const NO_DRAG = { 'data-no-drag': true }

const mayDrag = ({ target }: { target: EventTarget | null }) =>
  !(target instanceof Element && target.closest('[data-no-drag]'))

class TaskMouseSensor extends MouseSensor {
  static activators = MouseSensor.activators.map(({ eventName, handler }) => ({
    eventName,
    handler: ((event, options) => mayDrag(event.nativeEvent) && handler(event, options)) as typeof handler,
  }))
}

class TaskTouchSensor extends TouchSensor {
  static activators = TouchSensor.activators.map(({ eventName, handler }) => ({
    eventName,
    handler: ((event, options) => mayDrag(event.nativeEvent) && handler(event, options)) as typeof handler,
  }))
}

/** How Tasks are picked up in the planner: by moving the mouse, or by holding a finger still for a
 * moment, so that swiping still scrolls and tapping still opens. */
export function useTaskSensors() {
  return useSensors(
    useSensor(TaskMouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TaskTouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } })
  )
}
