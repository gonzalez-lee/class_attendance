const express = require('express');
const bodyParser = require('body-parser');
const path = require('path');
const db = require('./db');
const session = require('express-session');
const bcrypt = require('bcrypt');
const saltRounds = 10;

const app = express();
const PORT = process.env.PORT || 3000;

// 中间件
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

// 会话配置
app.use(session({
    secret: 'secret_key', // 应该使用环境变量
    resave: false,
    saveUninitialized: false,
    cookie: {
        maxAge: 24 * 60 * 60 * 1000 // 24小时
    }
}));

// 认证中间件
function isAuthenticated(req, res, next) {
    if (req.session && req.session.user) {
        return next();
    } else {
        res.redirect('/login');
    }
}

// 用户注册路由
app.get('/register', (req, res) => {
    res.render('register', { error: null });
});

app.post('/register', async (req, res) => {
    const { username, password, confirmPassword } = req.body;

    if (password !== confirmPassword) {
        return res.render('register', { error: '两次输入的密码不一致' });
    }

    try {
        // 检查用户名是否已存在
        const existingUser = await db.get(`SELECT * FROM users WHERE username = ?`, [username]);
        if (existingUser) {
            return res.render('register', { error: '用户名已存在' });
        }

        // 哈希密码
        const hashedPassword = await bcrypt.hash(password, saltRounds);

        // 创建新用户
        await db.run(`INSERT INTO users (username, password) VALUES (?, ?)`, [username, hashedPassword]);

        res.redirect('/login');
    } catch (error) {
        console.error('注册失败:', error);
        res.render('register', { error: '注册失败，请稍后重试' });
    }
});

// 用户登录路由
app.get('/login', (req, res) => {
    res.render('login', { error: null });
});

app.post('/login', async (req, res) => {
    const { username, password } = req.body;

    try {
        // 查找用户
        const user = await db.get(`SELECT * FROM users WHERE username = ?`, [username]);
        if (!user) {
            return res.render('login', { error: '用户名或密码错误' });
        }

        // 验证密码
        const passwordMatch = await bcrypt.compare(password, user.password);
        if (!passwordMatch) {
            return res.render('login', { error: '用户名或密码错误' });
        }

        // 存储用户信息到会话
        req.session.user = {
            id: user.id,
            username: user.username
        };

        res.redirect('/');
    } catch (error) {
        console.error('登录失败:', error);
        res.render('login', { error: '登录失败，请稍后重试' });
    }
});

// 用户登出路由
app.get('/logout', (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            console.error('登出失败:', err);
        }
        res.redirect('/login');
    });
});

// 设置视图引擎
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// 主页 - 显示所有课程
app.get('/', isAuthenticated, (req, res) => {
  db.all('SELECT * FROM courses WHERE user_id = ? ORDER BY created_at DESC', [req.session.user.id], (err, courses) => {
    if (err) {
      res.status(500).send('查询课程失败');
    } else {
      res.render('index', { courses, user: req.session.user });
    }
  });
});

// 添加课程页面
app.get('/courses/add', isAuthenticated, (req, res) => {
  res.render('add_course', { user: req.session.user });
});

// 保存课程
app.post('/courses', isAuthenticated, (req, res) => {
  const { name, type, start_date, end_date } = req.body;
  const userId = req.session.user.id;
  
  if (!name || !type || !start_date || !end_date) {
    return res.status(400).send('所有字段都是必填的');
  }

  db.run(
    'INSERT INTO courses (name, type, start_date, end_date, user_id) VALUES (?, ?, ?, ?, ?)',
    [name, type, start_date, end_date, userId],
    function(err) {
      if (err) {
        res.status(500).send('添加课程失败');
      } else {
        res.redirect('/');
      }
    }
  );
});

// 课程详情和日历页面
app.get('/courses/:id/calendar', isAuthenticated, (req, res) => {
  const courseId = req.params.id;
  const userId = req.session.user.id;
  
  db.get('SELECT * FROM courses WHERE id = ? AND user_id = ?', [courseId, userId], (err, course) => {
    if (err || !course) {
      res.status(404).send('课程不存在');
    } else {
      // 获取该课程的所有考勤记录
      db.all('SELECT date, status FROM attendance WHERE course_id = ? AND user_id = ?', [courseId, userId], (err, attendanceRecords) => {
        if (err) {
          res.status(500).send('查询考勤记录失败');
        } else {
          // 将考勤记录转换为对象，方便在前端使用
          const attendance = {};
          attendanceRecords.forEach(record => {
            attendance[record.date] = record.status;
          });
          
          res.render('calendar', { course, attendance, user: req.session.user });
        }
      });
    }
  });
});

// 保存考勤记录
app.post('/attendance', isAuthenticated, (req, res) => {
  const { course_id, date, status } = req.body;
  const userId = req.session.user.id;
  
  if (!course_id || !date || !status) {
    return res.status(400).send('所有字段都是必填的');
  }

  // 先检查是否已存在记录
  db.get(
    'SELECT id FROM attendance WHERE course_id = ? AND date = ? AND user_id = ?',
    [course_id, date, userId],
    (err, existingRecord) => {
      if (err) {
        return res.status(500).send('查询考勤记录失败');
      }

      let query, params;
      if (existingRecord) {
        // 更新现有记录
        query = 'UPDATE attendance SET status = ? WHERE id = ?';
        params = [status, existingRecord.id];
      } else {
        // 插入新记录
        query = 'INSERT INTO attendance (course_id, date, status, user_id) VALUES (?, ?, ?, ?)';
        params = [course_id, date, status, userId];
      }

      db.run(query, params, function(err) {
        if (err) {
          res.status(500).send('保存考勤记录失败');
        } else {
          res.json({ success: true });
        }
      });
    }
  );
});

// 获取考勤统计
app.get('/courses/:id/stats', isAuthenticated, (req, res) => {
  const courseId = req.params.id;
  const userId = req.session.user.id;
  
  db.all(
    'SELECT status, COUNT(*) as count FROM attendance WHERE course_id = ? AND user_id = ? GROUP BY status',
    [courseId, userId],
    (err, stats) => {
      if (err) {
        res.status(500).send('查询统计数据失败');
      } else {
        const statistics = {
          到课: 0,
          请假: 0,
          放假: 0
        };
        
        stats.forEach(item => {
          statistics[item.status] = item.count;
        });
        
        res.json(statistics);
      }
    }
  );
});

// 删除课程
app.post('/courses/:id/delete', isAuthenticated, (req, res) => {
  const courseId = req.params.id;
  const userId = req.session.user.id;
  
  // 先检查课程是否属于当前用户
  db.get('SELECT id FROM courses WHERE id = ? AND user_id = ?', [courseId, userId], (err, course) => {
    if (err || !course) {
      res.status(404).send('课程不存在');
    } else {
      // 删除课程
      db.run('DELETE FROM courses WHERE id = ?', [courseId], (err) => {
        if (err) {
          res.status(500).send('删除课程失败');
        } else {
          // 删除关联的考勤记录
          db.run('DELETE FROM attendance WHERE course_id = ? AND user_id = ?', [courseId, userId], (err) => {
            if (err) {
              console.error('删除考勤记录失败:', err);
            }
            res.redirect('/');
          });
        }
      });
    }
  });
});

// 启动服务器
app.listen(PORT, () => {
  console.log(`服务器运行在 http://localhost:${PORT}`);
});