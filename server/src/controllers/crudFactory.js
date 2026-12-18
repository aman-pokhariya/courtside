// One function that builds the standard actions (list, get one, create,
// update, delete, reorder) for any Mongoose model. Projects, skills, experience,
// education, certificates and blog posts all reuse it instead of repeating the same code.
import { deleteAllFiles, deleteReplacedFiles, fileIds } from '../utils/files.js';
import { HttpError } from '../utils/httpError.js';

/**
 * @param Model       the Mongoose model, like Project
 * @param options.label       name used in messages, like "Project"
 * @param options.sort        how the list is ordered
 * @param options.fileFields  fields holding Cloudinary files, cleaned up on change
 * @param options.prepare     optional async (data, existingDoc) => data, run before saving
 */
export function createCrudController(Model, { label = Model.modelName, sort = { createdAt: -1 }, fileFields = [], prepare } = {}) {
  async function findOr404(id) {
    const doc = await Model.findById(id);
    if (!doc) throw new HttpError(404, `${label} not found`);
    return doc;
  }

  return {
    // GET /api/admin/<things>
    async list(req, res) {
      res.json(await Model.find().sort(sort).lean());
    },

    // GET /api/admin/<things>/:id
    async getOne(req, res) {
      res.json(await findOr404(req.params.id));
    },

    // POST /api/admin/<things>
    async create(req, res) {
      const data = prepare ? await prepare(req.body, null) : req.body;
      const doc = await Model.create(data);
      res.status(201).json(doc);
    },

    // PUT /api/admin/<things>/:id
    async update(req, res) {
      const doc = await findOr404(req.params.id);
      const filesBefore = fileIds(doc, fileFields);
      const data = prepare ? await prepare(req.body, doc) : req.body;
      doc.set(data);
      await doc.save(); // save() runs the schema rules again
      await deleteReplacedFiles(filesBefore, doc, fileFields);
      res.json(doc);
    },

    // DELETE /api/admin/<things>/:id
    async remove(req, res) {
      const doc = await findOr404(req.params.id);
      await doc.deleteOne();
      await deleteAllFiles(doc, fileFields);
      res.status(204).end();
    },

    // PUT /api/admin/<things>/reorder with { ids: [...] } in the new order (Part 12).
    // bulkWrite sends all the updates to MongoDB in one round trip instead of one each.
    async reorder(req, res) {
      const { ids } = req.body;
      await Model.bulkWrite(
        ids.map((id, index) => ({ updateOne: { filter: { _id: id }, update: { $set: { order: index + 1 } } } })),
      );
      res.json(await Model.find().sort(sort).lean());
    },
  };
}
