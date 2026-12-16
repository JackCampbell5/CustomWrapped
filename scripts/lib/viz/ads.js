// "What advertisers think you're into": the themed ad segments from the Account export
// (built in scripts/lib/adThemes.js). One file, not per year: the export is a single snapshot.
export default {
  id: 'ads',
  build({ outputs }) {
    return outputs.ads ?? null;
  },
};
