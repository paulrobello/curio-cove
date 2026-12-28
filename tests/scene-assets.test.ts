import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import { themes } from "../src/themes";

type Zone = {id:string;x:number;y:number;width:number;height:number;kind:string;contact?:boolean};
type Scene = {id:string;themeId:string;path:string;width:number;height:number;zones:Zone[]};
describe("authored room artwork",()=>{
 test("safe immutable scene assets and bounded furniture/floor placement regions",()=>{
  const scenes = JSON.parse(readFileSync("src/scenes.json","utf8")) as Scene[];
  const themeIds = new Set(themes.map(t=>t.id)), ids=new Set<string>(), paths=new Set<string>();
  expect(scenes.length).toBeGreaterThanOrEqual(11);
  let size = 0;
  for (const s of scenes) {
   expect(s.id).toMatch(/^[A-Za-z0-9_-]{1,128}$/); expect(ids.has(s.id)).toBe(false); ids.add(s.id);
   expect(themeIds.has(s.themeId as typeof themes[number]["id"])).toBe(true);
   expect(s.path).toMatch(/^assets\/rooms\/[a-z0-9/-]+\.webp$/); expect(paths.has(s.path)).toBe(false);paths.add(s.path);
   const bytes=readFileSync(resolve("public")+sep+s.path);size+=bytes.length;
   expect(bytes.subarray(0,4).toString()).toBe("RIFF");expect(bytes.subarray(8,12).toString()).toBe("WEBP");
   expect(s.width).toBeGreaterThanOrEqual(640); expect(s.height).toBeGreaterThanOrEqual(640);
   expect(bytes.length).toBeLessThan(1_200_000);
   expect(s.zones.length).toBeGreaterThanOrEqual(3);
   expect(s.zones.some(z=>z.kind==="floor")).toBe(true);
   expect(s.zones.some(z=>z.kind!=="floor")).toBe(true);
   const zoneIds=new Set<string>();
   for(const z of s.zones){
    expect(z.id).toMatch(/^[A-Za-z0-9_-]+$/);expect(zoneIds.has(z.id)).toBe(false);zoneIds.add(z.id);
    expect(["floor","desk","shelf","counter"]).toContain(z.kind);
    expect([z.x,z.y,z.width,z.height].every(Number.isFinite)).toBe(true);
    expect(z.x).toBeGreaterThanOrEqual(0);expect(z.y).toBeGreaterThanOrEqual(0);
    expect(z.width).toBeGreaterThan(.004);expect(z.height).toBeGreaterThan(.004);
    if(z.contact!==undefined){expect(z.contact).toBe(true);expect(["desk","counter","shelf"]).toContain(z.kind);}
    expect(z.x+z.width).toBeLessThanOrEqual(1.000001);expect(z.y+z.height).toBeLessThanOrEqual(1.000001);
   }
  }
  for(const t of themes)expect(scenes.some(s=>s.themeId===t.id)).toBe(true);
  expect(size).toBeLessThan(10*1024*1024);
 });
});
