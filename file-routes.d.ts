// Minimaler Starttyp für den Dateirouter; wird mit dem Routing-Ausbau erweitert.
declare module "virtual:file-routes" {
  export const pageRoutes: readonly any[];
  const routes: readonly any[];
  export default routes;
}
