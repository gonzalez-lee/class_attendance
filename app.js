const express = require('express');
const bodyParser = require('body-parser');
const path = require('path');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

// 中间件
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

// 设置视图引擎
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// 主页 - 显示所有课程
app.get('/', (req, res) => {
  db.all('SELECT * FROM courses ORDER BY created_at DESC', (err, courses) => {
    if (err) {
      res.status(500).send('查询课程失败');
    } else {
      res.render('index', { courses });
    }
  });
});

// 添加课程页面
app.get('/courses/add', (req, res) => {
  res.render('add_course');
});

// 保存课程
app.post('/courses', (req, res) => {
  const { name, type, start_date, end_date } = req.body;
  
  if (!name || !type || !start_date || !end_date) {
    return res.status(400).send('所有字段都是必填的');
  }

  db.run(
    'INSERT INTO courses (name, type, start_date, end_date) VALUES (?, ?, ?, ?)',
    [name, type, start_date, end_date],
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
app.get('/courses/:id/calendar', (req, res) => {
  const courseId = req.params.id;
  
  db.get('SELECT * FROM courses WHERE id = ?', [courseId], (err, course) => {
    if (err || !course) {
      res.status(404).send('课程不存在');
    } else {
      // 获取该课程的所有考勤记录
      db.all('SELECT date, status FROM attendance WHERE course_id = ?', [courseId], (err, attendanceRecords) => {
        if (err) {
          res.status(500).send('查询考勤记录失败');
        } else {
          // 将考勤记录转换为对象，方便在前端使用
          const attendance = {};
          attendanceRecords.forEach(record => {
            attendance[record.date] = record.status;
          });
          
          res.render('calendar', { course, attendance });
        }
      });
    }
  });
});

// 保存考勤记录
app.post('/attendance', (req, res) => {
  const { course_id, date, status } = req.body;
  
  if (!course_id || !date || !status) {
    return res.status(400).send('所有字段都是必填的');
  }

  // 先检查是否已存在记录
  db.get(
    'SELECT id FROM attendance WHERE course_id = ? AND date = ?',
    [course_id, date],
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
        query = 'INSERT INTO attendance (course_id, date, status) VALUES (?, ?, ?)';
        params = [course_id, date, status];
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
app.get('/courses/:id/stats', (req, res) => {
  const courseId = req.params.id;
  
  db.all(
    'SELECT status, COUNT(*) as count FROM attendance WHERE course_id = ? GROUP BY status',
    [courseId],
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

// 启动服务器
app.listen(PORT, () => {
  console.log(`服务器运行在 http://localhost:${PORT}`);
});