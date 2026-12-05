import { office } from "@/lib/club-office-cloud";
import { BookingsWorkspace, type BookingOperations, type BookingProps } from "./BookingsWorkspace";

const operations: BookingOperations = {
  bookOwnGround: office.bookOwnGround,
  requestOtherGround: office.requestOtherGround,
  decideBooking: office.decideBooking,
  cancelBooking: office.cancelBooking,
  setGroundBookable: office.setGroundBookable,
  busySlots: office.busySlots,
};

export function BookingsPanel(
  props: Omit<BookingProps, "operations" | "practice" | "groundLabels">,
) {
  return <BookingsWorkspace {...props} operations={operations} />;
}
