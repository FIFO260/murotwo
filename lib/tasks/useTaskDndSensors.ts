import { KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors } from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";

/**
 * Shared across Kanban/Zoznam/Projekty drag targets. Mouse needs only a
 * small move threshold; touch needs a short press-and-hold (delay +
 * tolerance) so a vertical scroll gesture isn't mistaken for a drag start
 * — without it, every scroll on mobile would also pick up a card.
 */
export function useTaskDndSensors() {
  return useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
}
