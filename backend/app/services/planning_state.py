"""Boundary milik Inventory/Plans (Echa).

Semua perubahan revision dan invalidasi harus berada dalam satu transaksi
yang memegang lock planning_state. Interface diputuskan bersama Nafis/Echa
sebelum adapter MAGMA atau router inventory memanggil service ini.
"""
