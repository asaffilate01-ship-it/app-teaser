import { office } from "@/lib/club-office-cloud";
import { issueEquipment, returnEquipment } from "@/lib/equipment-cloud";
import { StoreWorkspace, type StoreProps } from "./StoreWorkspace";

export function StorePanel(
  props: Omit<StoreProps, "operations" | "reservedUnits" | "freeUnits" | "practice">,
) {
  return (
    <StoreWorkspace
      {...props}
      operations={{
        addItem: office.addItem,
        updateItem: office.updateItem,
        order: office.order,
        setOrder: office.setOrder,
        issueEquipment,
        returnEquipment,
      }}
    />
  );
}
