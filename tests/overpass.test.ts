import { test } from "node:test";
import assert from "node:assert/strict";
import { parseOverpassElements, scoutOverpass } from "../modules/scout/sources/overpass.ts";

test("parses OpenStreetMap Overpass solar businesses without leaking contact info", () => {
  const rows = parseOverpassElements(
    [
      {
        type: "node",
        id: 12345,
        tags: {
          name: "Coastal Solar Energy",
          website: "https://www.coastalsolar.in/contact",
          "addr:postcode": "575001",
          "addr:suburb": "Hampankatta",
          phone: "+91 9876543210",
          email: "sales@coastalsolar.in",
        },
      },
      {
        type: "way",
        id: 67890,
        tags: {
          name: "Coastal Solar Energy",
          "addr:postcode": "575001",
        },
      },
    ],
    "Mangalore"
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].businessDomain, "coastalsolar.in");
  assert.equal(rows[0].directoryPin, "575001");
  assert.equal(rows[0].addressClues?.district, "Mangalore");
  assert.equal(rows[0].addressClues?.locality, "Hampankatta");
  assert.equal(rows[0].sources[0], "https://www.openstreetmap.org/node/12345");
  assert.doesNotMatch(JSON.stringify(rows), /9876543210|sales@/);
});

test("Overpass scout recovers gracefully when endpoint is unavailable", async () => {
  const res = await scoutOverpass("Mangalore", 10, async () => {
    throw new Error("Network timeout");
  });
  assert.equal(res.candidates.length, 0);
  assert.match(res.step.message, /unavailable/i);
});

test("Pune matches solar businesses without counting Solaris venues or product-only manufacturers",async()=>{
  const names=["Solaris","Solaris Club","Solaris Swimming Pool","Solaris Sharda Niketan",
    "Solaris Tennis Court","Solaris Fitness Club","Outdoor Solar Street Light & Lithium Battery Manufacturer",
    "Example Solar Systems Pvt Ltd","Solar Tennis Club"];
  const rows=parseOverpassElements(names.map((name,id)=>({type:"node",id,tags:{name}})),"Pune");
  assert.deepEqual(rows.map(c=>c.name),["Example Solar Systems Pvt Ltd"]);
  assert.equal(parseOverpassElements([{type:"way",id:1,tags:{name:"Solar Arena",leisure:"sports_centre"}}],"Pune").length,0);
});
