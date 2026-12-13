// A guide whose base block stands in the air, 0.6 mm clear of the post behind it: its leaves are rooted where there is
// no frame, so the frame check moves their pull onto the post and warns that how the frame bends there is a guess
import { guided } from '../../../packages/flexures/test/own-block-guide.mjs';
export default () => guided({ post: 'apart' });
