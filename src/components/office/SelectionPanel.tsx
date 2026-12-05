import { office } from "@/lib/club-office-cloud";
import { changeTeamSheetPublication } from "@/lib/club-event-cloud";
import { SelectionWorkspace, type SelectionPanelProps } from "./SelectionWorkspace";

/** Production mutations remain behind the existing authenticated cloud services. */
export function SelectionPanel(props: SelectionPanelProps) {
  return (
    <SelectionWorkspace
      {...props}
      operations={{
        changeTeamPick: office.changeTeamPick,
        setTeamBattingOrder: office.setTeamBattingOrder,
        setRole: office.setRole,
        publish: changeTeamSheetPublication,
      }}
    />
  );
}
