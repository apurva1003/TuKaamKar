/* Ready-made chores. Edit freely: rec fields are recurrence (none/daily/weekly/monthly/weekdays/after), recEvery, recUnit, recDays (0 = Sunday). */
const after = (n, u) => ({ recurrence: "after", recEvery: n, recUnit: u });
const on = (...d) => ({ recurrence: "weekdays", recDays: d });
export const LIBRARY = [
  { group: "Kitchen", title: "Wash the dishes", recurrence: "daily" },
  { group: "Kitchen", title: "Wipe counters and stove", recurrence: "daily" },
  { group: "Kitchen", title: "Clean the fridge", ...after(1, "month"), steps: ["Throw out old food", "Wipe shelves", "Wash the trays", "Restock"] },
  { group: "Kitchen", title: "Deep clean the kitchen", ...after(1, "month"), steps: ["Tiles and backsplash", "Stove and burners", "Cabinet fronts", "Sink and drain", "Mop the floor"] },
  { group: "Kitchen", title: "Refill filtered water bottles", recurrence: "daily" },
  { group: "Laundry", title: "Run the washing machine", ...on(3, 6), steps: ["Load and start", "Hang to dry", "Fold and put away"] },
  { group: "Laundry", title: "Iron clothes", ...on(0) },
  { group: "Laundry", title: "Change bedsheets", ...after(1, "week") },
  { group: "Cleaning", title: "Sweep and mop", ...after(2, "day") },
  { group: "Cleaning", title: "Clean the bathroom", ...after(1, "week"), steps: ["Toilet", "Sink and mirror", "Shower area", "Floor"] },
  { group: "Cleaning", title: "Dust fans and shelves", ...after(2, "week") },
  { group: "Cleaning", title: "Take out the trash", recurrence: "daily" },
  { group: "Everyday", title: "Water the plants", ...after(2, "day") },
  { group: "Everyday", title: "Pay the electricity bill", recurrence: "monthly", notificationWorthy: true },
  { group: "Everyday", title: "Pay maintenance charges", recurrence: "monthly", notificationWorthy: true },
  { group: "Everyday", title: "Book a gas cylinder" },
  { group: "Everyday", title: "Pack for a trip", steps: ["Clothes", "Chargers", "Medicines", "Documents", "Lock windows and gas"] },
  { group: "House maintenance", area: "home", title: "Service the water purifier", ...after(6, "month") },
  { group: "House maintenance", area: "home", title: "Service the AC", ...after(6, "month") },
  { group: "House maintenance", area: "home", title: "Clean the chimney filter", ...after(1, "month") },
  { group: "House maintenance", area: "home", title: "Pest control", ...after(6, "month") },
  { group: "House maintenance", area: "home", title: "Descale the washing machine", ...after(2, "month") },
  { group: "House maintenance", area: "home", title: "Check the inverter battery", ...after(3, "month") },
  { group: "House maintenance", area: "home", title: "Service the vehicle", ...after(6, "month") }
];
