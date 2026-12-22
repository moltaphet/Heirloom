// Hash routes, so the app works on any static host with no rewrites.
//   #/            home: charters
//   #/charter/3   one charter
//   #/new         write a charter

import { useEffect, useState } from "react";

export type Route = { page: "home" } | { page: "charter"; id: number } | { page: "new" };

function parse(hash: string): Route {
  const path = hash.replace(/^#/, "") || "/";
  const m = path.match(/^\/charter\/(\d+)$/);
  if (m) return { page: "charter", id: Number(m[1]) };
  if (path === "/new") return { page: "new" };
  return { page: "home" };
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parse(window.location.hash));
  useEffect(() => {
    const on = () => { setRoute(parse(window.location.hash)); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

export const href = {
  home: "#/",
  charter: (id: number) => `#/charter/${id}`,
  write: "#/new",
};
