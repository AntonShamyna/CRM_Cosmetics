const { Product, Category } = require('../models');

const productInclude = [{ model: Category, through: { attributes: [] } }];

function normalizeCategoryIds(categoryIds) {
  if (categoryIds === undefined) return undefined;
  if (!Array.isArray(categoryIds)) {
    const err = new Error('categoryIds must be an array');
    err.statusCode = 400;
    throw err;
  }
  return categoryIds;
}

async function listProducts(req, res) {
  const products = await Product.findAll({ include: productInclude });
  res.json(products);
}

async function getProduct(req, res) {
  const product = await Product.findByPk(req.params.id, { include: productInclude });
  if (!product) return res.status(404).json({ error: 'Not found' });
  res.json(product);
}

async function createProduct(req, res) {
  const categoryIds = normalizeCategoryIds(req.body.categoryIds);
  const { categoryIds: _categoryIds, ...payload } = req.body;

  const product = await Product.create(payload);
  if (categoryIds) {
    await product.setCategories(categoryIds);
  }

  const created = await Product.findByPk(product.id, { include: productInclude });
  res.status(201).json(created);
}

async function updateProduct(req, res) {
  const product = await Product.findByPk(req.params.id);
  if (!product) return res.status(404).json({ error: 'Not found' });

  const categoryIds = normalizeCategoryIds(req.body.categoryIds);
  const { categoryIds: _categoryIds, ...payload } = req.body;

  await product.update(payload);
  if (categoryIds) {
    await product.setCategories(categoryIds);
  }

  const fresh = await Product.findByPk(product.id, { include: productInclude });
  res.json(fresh);
}

async function deleteProduct(req, res) {
  const product = await Product.findByPk(req.params.id);
  if (!product) return res.status(404).json({ error: 'Not found' });
  await product.destroy();
  res.status(204).send();
}

module.exports = {
  productInclude,
  listProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct
};
