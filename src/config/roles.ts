/** Roles the owner can give. The owner is whoever made the board. */
export const ROLES = [
  { id: "viewer", name: "Viewer" },
  { id: "editor", name: "Editor" },
] as const;
export type Role = (typeof ROLES)[number]["id"];

/** What the owner can switch on for a board's editors. Each has a column on the board. */
export const SWITCHES = [
  { id: "deleteCards", name: "Delete cards" },
  { id: "manageLists", name: "Manage lists", hint: "Add, rename and delete. A list that holds cards also needs \"Delete cards\"." },
  { id: "manageLabels", name: "Manage labels", hint: "Create, change and delete." },
  { id: "changeLook", name: "Change the board's name, icon and cover" },
] as const;
export type Switch = (typeof SWITCHES)[number]["id"];
export type Switches = Record<Switch, boolean>;

/** Everything a role can allow. Sharing and deleting the board are never here: only the owner can. */
export type Action = "editCards" | Switch;
export type Allowed = Record<Action, boolean>;
