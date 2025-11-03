const axios = require('axios');
const tough = require('tough-cookie');

// 配置axios使用cookie jar
const cookieJar = new tough.CookieJar();
const client = axios.create({
  baseURL: 'http://localhost:3000',
  withCredentials: true,
  validateStatus: (status) => status >= 200 && status < 303 // 允许重定向
});

// 添加请求拦截器来处理cookies
client.interceptors.request.use((config) => {
  return cookieJar.getCookies('http://localhost:3000').then((cookies) => {
    config.headers.Cookie = cookies.join('; ');
    return config;
  });
});

// 添加响应拦截器来保存cookies
client.interceptors.response.use((response) => {
  if (response.headers['set-cookie']) {
    response.headers['set-cookie'].forEach((cookie) => {
      cookieJar.setCookie(cookie, 'http://localhost:3000');
    });
  }
  return response;
});

async function testFeatures() {
  try {
    console.log('测试用户注册...');
    // 注册用户
    await client.post('/register', {
      username: 'testuser',
      password: 'testpassword',
      confirmPassword: 'testpassword'
    });
    console.log('注册成功');

    console.log('\n测试用户登录...');
    // 登录用户
    const loginResponse = await client.post('/login', {
      username: 'testuser',
      password: 'testpassword'
    });
    console.log('登录成功');

    console.log('\n测试添加课程...');
    // 添加课程
    await client.post('/courses', {
      name: '数学课程',
      type: '文化',
      start_date: '2023-01-01',
      end_date: '2023-12-31'
    });
    console.log('添加课程成功');

    console.log('\n测试获取课程列表...');
    // 获取课程列表
    const homeResponse = await client.get('/');
    const homeHtml = homeResponse.data;
    console.log('获取课程列表成功');

    // 从HTML中提取课程ID
    const courseIdMatches = homeHtml.match(/courses\/(\d+)\/calendar/g);
    if (!courseIdMatches || courseIdMatches.length === 0) {
      throw new Error('未找到课程ID');
    }
    const courseIdMatch = courseIdMatches[0].match(/courses\/(\d+)\/calendar/);
    if (!courseIdMatch) {
      throw new Error('未找到课程ID');
    }
    const courseId = courseIdMatch[1];
    console.log(`找到课程ID: ${courseId}`);

    console.log('\n测试添加考勤记录...');
    // 添加考勤记录
    const attendanceResponse = await client.post('/attendance', {
      course_id: courseId,
      date: '2023-01-02',
      status: 'present'
    });
    console.log('添加考勤记录成功:', attendanceResponse.data);

    console.log('\n测试获取考勤统计...');
    // 获取考勤统计
    const statsResponse = await client.get(`/courses/${courseId}/stats`);
    console.log('获取考勤统计成功:', statsResponse.data);

    console.log('\n测试删除课程...');
    // 删除课程
    await client.post(`/courses/${courseId}/delete`);
    console.log('删除课程成功');

    console.log('\n所有测试完成!');
    process.exit(0);
  } catch (error) {
    console.error('测试失败:', error.message);
    console.error('错误详情:', error.response ? error.response.data : '无响应数据');
    process.exit(1);
  }
}

// 运行测试
testFeatures();