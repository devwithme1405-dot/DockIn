"use client";

import { useEffect } from "react";
import { OutpassHome } from "@/components/v3/Outpass";
import { isCampus, useCampus } from "@/lib/campus/flag";
import { goTab } from "@/lib/tabs";

/** Outpass as a section of its own. Only the new look has it; the everyday look opens it over Today. */
export default function OutpassPage() {
  const campus = useCampus();
  useEffect(() => {
    if (!isCampus() && window.location.pathname === "/outpass") goTab("/");
  }, []);
  return campus ? <OutpassHome /> : null;
}
