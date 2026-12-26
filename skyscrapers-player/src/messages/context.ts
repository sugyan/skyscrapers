import { createContext, useContext } from "react";
import { defaultMessages, type Messages } from "./default-messages";

/** The texts of the components in `<Player>`, which sets its `messages`. */
export const MessagesContext = createContext<Messages>(defaultMessages);

/** Every text the player shows, as the host wants it. */
export function useMessages(): Messages {
  return useContext(MessagesContext);
}
