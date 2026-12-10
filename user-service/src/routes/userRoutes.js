const express = require('express');
const {
  getUserByAdmin,
  updateUserByAdmin,
  createUser,
  getUsers,
  getUserById,
  updateUser,
  getAddresses,
  addAddress,
  updateAddress,
  deleteAddress,
  setDefaultAddress
} = require('../controllers/userController');

const router = express.Router();

// Admin routes go first so "/admin/:id" is never read as a user id.
router.get('/admin/:id', getUserByAdmin);
router.put('/admin/:id', updateUserByAdmin);
router.post('/', createUser);
router.get('/', getUsers);
router.get('/:id', getUserById);
router.put('/:id', updateUser);
router.get('/:id/addresses', getAddresses);
router.post('/:id/addresses', addAddress);
router.put('/:id/addresses/:addressId', updateAddress);
router.delete('/:id/addresses/:addressId', deleteAddress);
router.put('/:id/addresses/:addressId/default', setDefaultAddress);

module.exports = router;
