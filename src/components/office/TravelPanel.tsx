import { office } from "@/lib/club-office-cloud";
import { TravelWorkspace, type TravelProps } from "./TravelWorkspace";

export function TravelPanel(props: Omit<TravelProps, "operations" | "practice" | "seatCounts">) {
  return (
    <TravelWorkspace
      {...props}
      operations={{
        updateEvent: office.updateEvent,
        offerRide: office.offerRide,
        cancelRide: office.cancelRide,
        setSeat: office.setSeat,
        requestSeat: office.requestSeat,
        approveDriver: office.approveDriver,
        revokeDriver: office.revokeDriver,
      }}
    />
  );
}
