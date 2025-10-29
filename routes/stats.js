const express = require('express');
const router = express.Router();
const Order = require('../models/Order');
const Product = require('../models/Product');
const User = require('../models/User');
const { protect, admin } = require('../middleware/auth');

// Obtener estadísticas generales (admin)
router.get('/dashboard', protect, admin, async (req, res) => {
  try {
    // Total de ventas
    const orders = await Order.find();
    const totalSales = orders.reduce((sum, order) => sum + order.totalAmount, 0);

    // Total de órdenes
    const totalOrders = orders.length;

    // Total de productos
    const totalProducts = await Product.countDocuments();

    // Total de usuarios
    const totalUsers = await User.countDocuments({ isAdmin: false });

    // Productos con bajo stock
    const lowStockProducts = await Product.find({ stock: { $lt: 10 } }).limit(5);

    // Productos más vendidos
    const topProducts = await Product.find().sort({ sold: -1 }).limit(5);

    // Ventas por categoría
    const salesByCategory = await Order.aggregate([
      { $unwind: '$items' },
      {
        $lookup: {
          from: 'products',
          localField: 'items.product',
          foreignField: '_id',
          as: 'productInfo'
        }
      },
      { $unwind: '$productInfo' },
      {
        $group: {
          _id: '$productInfo.category',
          totalSales: { $sum: { $multiply: ['$items.quantity', '$items.price'] } },
          totalItems: { $sum: '$items.quantity' }
        }
      },
      { $sort: { totalSales: -1 } }
    ]);

    // Ventas por mes (últimos 6 meses)
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

    const salesByMonth = await Order.aggregate([
      { $match: { createdAt: { $gte: sixMonthsAgo } } },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' }
          },
          totalSales: { $sum: '$totalAmount' },
          orderCount: { $sum: 1 }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } }
    ]);

    // Órdenes recientes
    const recentOrders = await Order.find()
      .populate('user', 'name email')
      .sort({ createdAt: -1 })
      .limit(5);

    res.json({
      summary: {
        totalSales,
        totalOrders,
        totalProducts,
        totalUsers
      },
      lowStockProducts,
      topProducts,
      salesByCategory,
      salesByMonth,
      recentOrders
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Estadísticas de productos (admin)
router.get('/products', protect, admin, async (req, res) => {
  try {
    const products = await Product.find().sort({ sold: -1 });
    
    const stats = {
      total: products.length,
      inStock: products.filter(p => p.stock > 0).length,
      outOfStock: products.filter(p => p.stock === 0).length,
      lowStock: products.filter(p => p.stock > 0 && p.stock < 10).length
    };

    res.json({ stats, products });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;