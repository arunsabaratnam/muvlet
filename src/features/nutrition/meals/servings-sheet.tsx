import { NumberSheet } from '../number-sheet';

/** Servings people can log: at least a quarter, at most 20. */
const FEWEST = 0.25;
const MOST = 20;

type ServingsSheetProps = {
  visible: boolean;
  servings: number;
  onDone: (servings: number) => void;
  onClose: () => void;
};

/** "Other amount" for a saved meal: any number of servings from ¼ to 20. */
export function ServingsSheet({ visible, servings, onDone, onClose }: ServingsSheetProps) {
  return (
    <NumberSheet
      visible={visible}
      title="How many servings?"
      label="Servings"
      unit="servings"
      value={servings}
      min={FEWEST}
      max={MOST}
      onDone={onDone}
      onClose={onClose}
    />
  );
}
