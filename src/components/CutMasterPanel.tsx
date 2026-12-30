import type { KeepSegment } from '../auto/silence';
import CutMasterFlow from '../cutmaster/CutMasterFlow';

/**
 * CutMaster tab = one coherent flow (upload → style → framing → auto
 * edit → scenes → Make MP4). Old demo panels stay in src/cutmaster for
 * reference but are not mounted — no duplicate tabs/features.
 */
export default function CutMasterPanel(props: {
  onAdd: (t: string) => void;
  onVideo: (f: File) => void;
  onCues?: (c: any[]) => void;
  onDuration?: (d: number) => void;
  initialFile?: File | null;
  onApplyCuts?: (segments: KeepSegment[], file: File) => boolean;
  onExport?: () => void;
}) {
  return <CutMasterFlow {...props} />;
}
