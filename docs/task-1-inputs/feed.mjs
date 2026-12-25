const { TITLE, LISTING } = process.env;
if (!TITLE || !LISTING) throw Error("Missing listing data");
globalThis.fetch = async (url) => {
  if (url !== "https://remoteok.com/api") throw Error("Unexpected feed");
  return Response.json([{
    id: LISTING, position: TITLE, company: "Acme", location: "Remote",
    url: "https://acme.test/opening", description: "Build tools", tags: ["ai"]
  }]);
};
