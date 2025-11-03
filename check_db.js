const db = require('./db');

// 检查数据库表结构
db.all('SELECT name FROM sqlite_master WHERE type="table"', (err, tables) => {
  if (err) {
    console.error('查询表失败:', err);
    return;
  }

  console.log('数据库中的表:');
  tables.forEach(table => {
    console.log(`- ${table.name}`);
  });

  // 检查users表结构
  console.log('\nusers表结构:');
  db.all('PRAGMA table_info(users)', (err, columns) => {
    if (err) {
      console.error('查询users表结构失败:', err);
      return;
    }
    columns.forEach(column => {
      console.log(`- ${column.name} (${column.type})`);
    });

    // 检查courses表结构
    console.log('\ncourses表结构:');
    db.all('PRAGMA table_info(courses)', (err, columns) => {
      if (err) {
        console.error('查询courses表结构失败:', err);
        return;
      }
      columns.forEach(column => {
        console.log(`- ${column.name} (${column.type})`);
      });

      // 检查attendance表结构
      console.log('\nattendance表结构:');
      db.all('PRAGMA table_info(attendance)', (err, columns) => {
        if (err) {
          console.error('查询attendance表结构失败:', err);
          return;
        }
        columns.forEach(column => {
          console.log(`- ${column.name} (${column.type})`);
        });

        // 关闭数据库连接
        db.close((err) => {
          if (err) {
            console.error('关闭数据库连接失败:', err);
          }
        });
      });
    });
  });
});